//! Team formation and management
//!
//! This module handles the formation and management of teams in team-based
//! Fuiz games. It supports both random team assignment and preference-based
//! team formation where players can choose their preferred teammates.

use std::collections::BTreeSet;

use crate::tick::Tick;
use itertools::Itertools;
use rustc_hash::FxHashMap;
#[cfg(feature = "serializable")]
use serde::{Deserialize, Serialize};

use super::{
    names,
    options::Profanity,
    session::TunnelFinder,
    watcher::{self, Id, Watchers},
};

/// Manages team formation and player-to-team assignments
///
/// This struct handles the complex process of forming balanced teams,
/// either through random assignment or by respecting player preferences
/// for teammates. It also manages team naming and maintains the mapping
/// between players and their assigned teams.
#[derive(Debug)]
#[cfg_attr(feature = "serializable", derive(Serialize, Deserialize))]
pub struct TeamManager<N: names::NamingScheme> {
    /// Mapping from player ID to their team ID
    player_to_team: FxHashMap<Id, Id>,
    /// Ideal size for each team
    pub optimal_size: usize,
    /// Whether to use random assignment or preference-based assignment
    assign_random: bool,
    /// Style for generating team names
    name_style: N,

    /// Player preferences for teammates (only used in non-random mode)
    preferences: Option<FxHashMap<Id, Vec<Id>>>,

    /// Finalized list of teams with their IDs and names (computed once)
    teams: Option<Vec<(Id, String)>>,
    /// Index for round-robin assignment of players to teams
    next_team_to_receive_player: usize,

    /// Mapping from team ID to list of player IDs in that team
    team_to_players: FxHashMap<Id, Vec<Id>>,
}

#[derive(PartialEq, Eq, PartialOrd, Ord)]
struct PreferenceGroup(usize, Vec<Id>);

impl From<&Vec<Id>> for PreferenceGroup {
    fn from(players: &Vec<Id>) -> Self {
        Self(players.len(), players.clone())
    }
}

impl<N: names::NamingScheme> TeamManager<N> {
    /// Creates a new team manager with the specified configuration
    ///
    /// # Arguments
    ///
    /// * `optimal_size` - The ideal number of players per team
    /// * `assign_random` - Whether to assign players randomly or use preferences
    /// * `name_style` - The style for generating team names
    ///
    /// # Returns
    ///
    /// A new `TeamManager` instance ready for team formation
    pub fn new(optimal_size: usize, assign_random: bool, name_style: N) -> Self {
        Self {
            player_to_team: FxHashMap::default(),
            team_to_players: FxHashMap::default(),
            assign_random,
            name_style,
            optimal_size,
            preferences: if assign_random {
                None
            } else {
                Some(FxHashMap::default())
            },
            teams: None,
            next_team_to_receive_player: 0,
        }
    }

    /// Returns whether this team manager uses random assignment
    ///
    /// # Returns
    ///
    /// `true` if teams are formed randomly, `false` if preferences are used
    pub fn is_random_assignments(&self) -> bool {
        self.assign_random
    }

    /// Finalizes team formation and assigns all players to teams
    ///
    /// This method performs the actual team formation process, creating
    /// teams based on player preferences (if enabled) or random assignment.
    /// It also generates team names and updates player objects with their
    /// team information.
    ///
    /// # Arguments
    ///
    /// * `watchers` - The watchers manager containing all players
    /// * `names` - The names manager for generating team names
    /// * `tunnel_finder` - Function to find communication tunnels for players
    pub fn finalize<F: TunnelFinder>(
        &mut self,
        watchers: &mut Watchers,
        names: &mut names::Names,
        tick: impl Tick,
        tunnel_finder: F,
        profanity: Profanity,
    ) {
        if self.teams.is_none() {
            // One generator for the whole call: the shuffle and the team ids
            // must draw from the same sequence for a replay to land here again.
            let mut rng = tick.rng();
            let players = Self::get_players(watchers, tunnel_finder);
            let preference_groups = self.create_preference_groups_with(&players, &mut rng);
            let balanced_teams = self.balance_teams(&preference_groups, players.len());
            let team_id_names = self.create_team_id_names_with(balanced_teams, names, profanity, &mut rng);
            let result = self.assign_all_players_to_teams(&team_id_names, watchers);
            self.teams = Some(result);
        }
    }

    fn get_players<F: TunnelFinder>(watchers: &Watchers, tunnel_finder: F) -> Vec<Id> {
        watchers
            .specific_iter(watcher::ValueKind::Player, tunnel_finder)
            .map(|(id, _, _)| id)
            .collect_vec()
    }

    fn get_player_preferences(&self, player_id: Id) -> Option<Vec<Id>> {
        self.preferences
            .as_ref()
            .and_then(|p| p.get(&player_id))
            .map(std::borrow::ToOwned::to_owned)
    }

    /// Grouping drawn from the global generator. Tests and other callers with
    /// no tick to hand; message paths use [`Self::create_preference_groups_with`].
    #[cfg(test)]
    fn create_preference_groups(&self, players: &[Id]) -> Vec<Vec<Id>> {
        self.create_preference_groups_with(players, &mut crate::tick::testing::TestRng::new())
    }

    fn create_preference_groups_with(&self, players: &[Id], rng: &mut impl crate::tick::Rng) -> Vec<Vec<Id>> {
        // Random mode has no preferences; every player is trivially their own group.
        if self.assign_random {
            let mut groups: Vec<Vec<Id>> = players.iter().map(|&id| vec![id]).collect();
            if groups.is_empty() {
                groups.push(Vec::new());
            }
            return groups;
        }

        let mut preference_groups = players
            .iter()
            .map(|&id| {
                let mutual_preferences = self
                    .get_player_preferences(id)
                    .unwrap_or_default()
                    .into_iter()
                    .filter(|&pref| self.get_player_preferences(pref).unwrap_or_default().contains(&id))
                    .min()
                    .unwrap_or(id)
                    .min(id);
                (mutual_preferences, id)
            })
            .sorted()
            .chunk_by(|(smallest_mutual, _)| *smallest_mutual)
            .into_iter()
            .map(|(_, group)| {
                let mut players: Vec<Id> = group.map(|(_, player_id)| player_id).collect();
                rng.shuffle(&mut players);
                players
            })
            .sorted_by_key(Vec::len)
            .rev()
            .collect_vec();

        if preference_groups.is_empty() {
            preference_groups.push(Vec::new());
        }

        preference_groups
    }

    fn balance_teams(&self, teams: &[Vec<Id>], players_count: usize) -> Vec<Vec<Id>> {
        if teams.len() == players_count {
            self.redistribute_single_player_teams(teams)
        } else {
            self.merge_teams_optimally(teams)
        }
    }

    fn redistribute_single_player_teams(&self, teams: &[Vec<Id>]) -> Vec<Vec<Id>> {
        let total_teams = teams.len().div_ceil(self.optimal_size);
        let remainder = teams.len() % total_teams;
        let base_size = teams.len() / total_teams;

        let small_team_count = total_teams - remainder;
        let big_team_size = base_size + 1;

        let split_point = small_team_count * base_size;
        let (small_teams, big_teams) = teams.split_at(split_point);

        small_teams
            .chunks(base_size)
            .map(|chunk| chunk.iter().flatten().copied().collect())
            .chain(
                big_teams
                    .chunks(big_team_size)
                    .map(|chunk| chunk.iter().flatten().copied().collect()),
            )
            .collect()
    }

    fn merge_teams_optimally(&self, teams: &[Vec<Id>]) -> Vec<Vec<Id>> {
        let mut sorted_teams: BTreeSet<PreferenceGroup> = BTreeSet::new();

        for team in teams {
            let available_space = self.optimal_size.saturating_sub(team.len()) + 1;

            if let Some(compatible_team) = sorted_teams
                .range(..(PreferenceGroup(available_space, Vec::new())))
                .next_back()
                .map(|group| group.1.clone())
            {
                sorted_teams.remove(&(&compatible_team).into());
                let merged_team: Vec<Id> = team.iter().chain(compatible_team.iter()).copied().collect();
                sorted_teams.insert((&merged_team).into());
            } else {
                sorted_teams.insert(team.into());
            }
        }

        Self::consolidate_single_member_teams(sorted_teams)
    }

    fn consolidate_single_member_teams(mut teams: BTreeSet<PreferenceGroup>) -> Vec<Vec<Id>> {
        if let Some(smallest) = teams.pop_first() {
            if smallest.0 == 1 {
                if let Some(second_smallest) = teams.pop_first() {
                    let consolidated: Vec<Id> = smallest.1.into_iter().chain(second_smallest.1).collect();
                    teams.insert((&consolidated).into());
                } else {
                    teams.insert(smallest);
                }
            } else {
                teams.insert(smallest);
            }
        }

        teams.into_iter().map(|group| group.1).collect()
    }

    /// Team ids drawn from the global generator. Tests and other callers with
    /// no tick to hand; message paths use [`Self::create_team_id_names_with`].
    #[cfg(test)]
    fn create_team_id_names(
        &self,
        teams: Vec<Vec<Id>>,
        names: &mut names::Names,
        profanity: Profanity,
    ) -> Vec<(Id, String, Vec<Id>)> {
        self.create_team_id_names_with(teams, names, profanity, &mut crate::tick::testing::TestRng::new())
    }

    fn create_team_id_names_with(
        &self,
        teams: Vec<Vec<Id>>,
        names: &mut names::Names,
        profanity: Profanity,
        rng: &mut impl crate::tick::Rng,
    ) -> Vec<(Id, String, Vec<Id>)> {
        teams
            .into_iter()
            .map(|players| {
                let team_id = Id::from_rng(rng);
                let team_name = self.generate_unique_team_name(team_id, names, profanity, rng);
                (team_id, team_name, players)
            })
            .collect()
    }

    fn assign_all_players_to_teams(
        &mut self,
        teams: &[(Id, String, Vec<Id>)],
        watchers: &mut Watchers,
    ) -> Vec<(Id, String)> {
        teams
            .iter()
            .map(|(team_id, team_name, players)| {
                self.assign_players_to_team(players, *team_id, team_name, watchers);
                (*team_id, team_name.clone())
            })
            .collect()
    }

    fn generate_unique_team_name(
        &self,
        team_id: Id,
        names: &mut names::Names,
        profanity: Profanity,
        rng: &mut impl crate::tick::Rng,
    ) -> String {
        loop {
            let name = self.name_style.get_plural_name(rng);

            if let Ok(unique_name) = names.set_name(team_id, &name, profanity) {
                return unique_name;
            }
        }
    }

    /// Gets the current team assignments
    ///
    /// Returns a list of tuples where each tuple contains a team name and
    /// a list of player names in that team. This is useful for displaying
    /// the team composition to participants.
    ///
    /// # Arguments
    ///
    /// * `names` - The names manager for resolving player and team names
    ///
    /// # Returns
    ///
    /// A vector of tuples, each containing a team name and a vector of player names
    pub fn team_assignments(&self, names: &names::Names) -> Vec<(String, Vec<String>)> {
        // Formation order rather than the map's, so every summary of the game
        // lists the teams alike.
        self.teams
            .iter()
            .flatten()
            .map(|(team_id, _)| {
                let players = self.team_to_players.get(team_id).map_or(&[][..], Vec::as_slice);
                let team_name = names.get_name_or_unknown(team_id).to_owned();
                let player_names = players
                    .iter()
                    .map(|player_id| names.get_name_or_unknown(player_id).to_owned())
                    .collect_vec();
                (team_name, player_names)
            })
            .collect()
    }

    fn assign_players_to_team(&mut self, players: &[Id], team_id: Id, team_name: &str, watchers: &mut Watchers) {
        for &player_id in players {
            self.player_to_team.insert(player_id, team_id);
            watchers.update_watcher_value(
                player_id,
                watcher::Value::Player(watcher::PlayerValue::Team {
                    team_name: team_name.to_owned(),
                    team_id,
                }),
            );
        }
        self.team_to_players.insert(team_id, players.to_vec());
    }

    /// Gets the names of all formed teams
    ///
    /// Returns every team name created during the team formation process, in
    /// formation order, for the host's team display.
    ///
    /// # Returns
    ///
    /// `Some(Vec<&str>)` containing team names if teams have been finalized, or
    /// `None` if team formation hasn't completed yet
    pub fn team_names(&self) -> Option<Vec<&str>> {
        self.teams
            .as_ref()
            .map(|v| v.iter().map(|(_, team_name)| team_name.as_str()).collect())
    }

    /// Every team in formation order, each with its member ids.
    ///
    /// [`Self::team_assignments`] answers the same question for the end-of-game
    /// summary, with names already resolved. This one hands back the ids,
    /// which is what a caller needs to ask who is still connected.
    ///
    /// # Returns
    ///
    /// `Some` iterator of `(team_name, member_ids)` if teams have been
    /// finalized, or `None` if team formation hasn't completed yet
    pub fn rosters(&self) -> Option<impl Iterator<Item = (&str, &[Id])>> {
        self.teams.as_ref().map(|teams| {
            teams.iter().map(|(team_id, team_name)| {
                // A team whose members all left is still a team; it lists empty
                // rather than disappearing.
                let members = self.team_to_players.get(team_id).map_or(&[][..], Vec::as_slice);
                (team_name.as_str(), members)
            })
        })
    }

    /// Gets the team ID for a specific player
    ///
    /// Looks up which team a player has been assigned to during the team
    /// formation process.
    ///
    /// # Arguments
    ///
    /// * `player_id` - The player's unique identifier
    ///
    /// # Returns
    ///
    /// `Some(Id)` containing the team's ID if the player is assigned to a team,
    /// or `None` if the player hasn't been assigned yet
    pub fn get_team(&self, player_id: Id) -> Option<Id> {
        self.player_to_team.get(&player_id).copied()
    }

    /// Sets teammate preferences for a player
    ///
    /// Records a player's preferred teammates for use during team formation.
    /// This is only relevant when random assignment is disabled.
    ///
    /// # Arguments
    ///
    /// * `player_id` - The player setting preferences
    /// * `preferences` - List of preferred teammate IDs
    pub fn set_preferences(&mut self, player_id: Id, preferences: Vec<Id>) {
        if let Some(prefs) = &mut self.preferences {
            prefs.insert(player_id, preferences);
        }
    }

    /// Appends `teammate_id` to `player_id`'s preference list if absent.
    /// No-op in random mode or when the entry is already present.
    pub fn add_preference(&mut self, player_id: Id, teammate_id: Id) {
        if let Some(prefs) = &mut self.preferences {
            let entry = prefs.entry(player_id).or_default();
            if !entry.contains(&teammate_id) {
                entry.push(teammate_id);
            }
        }
    }

    /// Removes `teammate_id` from `player_id`'s preference list.
    pub fn remove_preference(&mut self, player_id: Id, teammate_id: Id) {
        if let Some(prefs) = &mut self.preferences
            && let Some(entry) = prefs.get_mut(&player_id)
        {
            entry.retain(|&id| id != teammate_id);
        }
    }

    /// Drops every trace of a player: their outgoing preferences, any mentions
    /// of them in other players' preference lists, and (post-finalize) their
    /// team assignment.
    pub fn remove_player(&mut self, player_id: Id) {
        if let Some(prefs) = &mut self.preferences {
            prefs.remove(&player_id);
            for entry in prefs.values_mut() {
                entry.retain(|&id| id != player_id);
            }
        }
        if let Some(team_id) = self.player_to_team.remove(&player_id)
            && let Some(roster) = self.team_to_players.get_mut(&team_id)
        {
            roster.retain(|&id| id != player_id);
        }
    }

    /// Whether `player_id` has `teammate_id` in their preference list.
    pub fn has_preference(&self, player_id: Id, teammate_id: Id) -> bool {
        self.preferences
            .as_ref()
            .and_then(|p| p.get(&player_id))
            .is_some_and(|v| v.contains(&teammate_id))
    }

    /// Number of teammates `player_id` currently has selected.
    pub fn preference_count(&self, player_id: Id) -> usize {
        self.preferences
            .as_ref()
            .and_then(|p| p.get(&player_id))
            .map_or(0, Vec::len)
    }

    /// Adds a new player to an existing team
    ///
    /// Assigns a player to a team after the initial team formation has been
    /// completed. Uses round-robin assignment to balance team sizes.
    ///
    /// # Arguments
    ///
    /// * `player_id` - The player to add to a team
    /// * `watchers` - The watchers manager to update with team information
    ///
    /// # Returns
    ///
    /// `Some(String)` containing the team name if successfully added,
    /// or `None` if team formation hasn't been completed
    ///
    /// # Panics
    ///
    /// Panics if the player is already assigned to a team or if there are no teams available
    ///
    pub fn add_player(&mut self, player_id: Id, watchers: &mut Watchers) -> Option<String> {
        if let Some(team) = self.get_team(player_id) {
            return self
                .teams
                .as_ref()
                .and_then(|teams| teams.iter().find(|(id, _)| *id == team))
                .map(|(_, name)| name.to_owned());
        }

        if let Some(teams) = self.teams.as_ref() {
            let next_index = self.next_team_to_receive_player;

            self.next_team_to_receive_player += 1;

            let (team_id, team_name) = teams
                .get(next_index % teams.len())
                .expect("there is always at least one team");

            self.player_to_team.insert(player_id, *team_id);

            let p = self.team_to_players.get_mut(team_id).expect("team should exist");

            p.push(player_id);

            watchers.update_watcher_value(
                player_id,
                watcher::Value::Player(watcher::PlayerValue::Team {
                    team_name: team_name.to_owned(),
                    team_id: *team_id,
                }),
            );

            Some(team_name.to_owned())
        } else {
            None
        }
    }

    /// Gets all members of a player's team
    ///
    /// Returns the list of all player IDs that belong to the same team
    /// as the specified player.
    ///
    /// # Arguments
    ///
    /// * `player_id` - The player whose teammates to retrieve
    ///
    /// # Returns
    ///
    /// `Some(Vec<Id>)` containing all team member IDs (including the player),
    /// or `None` if the player is not assigned to a team
    pub fn team_members(&self, player_id: Id) -> Option<Vec<Id>> {
        self.get_team(player_id)
            .and_then(|team_id| self.team_to_players.get(&team_id).cloned())
    }

    /// Gets a player's index within their team
    ///
    /// Determines the positional index of a player within their team,
    /// considering only team members that satisfy the provided condition.
    /// This is useful for determining speaking order or turn-based interactions.
    ///
    /// # Arguments
    ///
    /// * `player_id` - The player whose team index to find
    /// * `f` - Filter function to determine which team members to consider
    ///
    /// # Returns
    ///
    /// `Some(usize)` containing the player's index within their filtered team,
    /// or `None` if the player is not found in the team or not assigned to a team
    ///
    /// # Type Parameters
    ///
    /// * `F` - Function type for filtering team members
    pub fn team_index<F: Fn(Id) -> bool>(&self, player_id: Id, f: F) -> Option<usize> {
        self.get_team(player_id)
            .and_then(|team_id| self.team_to_players.get(&team_id))
            .and_then(|p| {
                p.iter()
                    .filter(|id| f(**id))
                    .enumerate()
                    .find_map(|(index, current_player_id)| {
                        if *current_player_id == player_id {
                            Some(index)
                        } else {
                            None
                        }
                    })
            })
    }

    /// Gets the number of alive team members for a player's team
    ///
    /// Returns the count of team members that satisfy the aliveness check,
    /// with a minimum of 1. If the player has no team, returns 1.
    pub fn alive_team_size<F: TunnelFinder>(&self, player_id: Id, tunnel_finder: &F) -> usize {
        self.team_members(player_id).map_or(1, |members| {
            members
                .into_iter()
                .filter(|id| Watchers::is_alive(*id, tunnel_finder))
                .count()
                .max(1)
        })
    }

    /// Gets a player's index among alive team members
    ///
    /// Returns the player's positional index considering only alive members,
    /// or 0 if the player is not found.
    pub fn alive_team_index<F: TunnelFinder>(&self, player_id: Id, tunnel_finder: &F) -> usize {
        self.team_index(player_id, |id| Watchers::is_alive(id, tunnel_finder))
            .unwrap_or(0)
    }

    /// Gets all team IDs that have been created
    ///
    /// Returns a list of all team identifiers that were created during
    /// the team formation process.
    ///
    /// # Returns
    ///
    /// A vector containing all team IDs, or an empty vector if teams
    /// haven't been finalized yet
    pub fn all_ids(&self) -> Vec<Id> {
        self.teams
            .as_ref()
            .map_or(Vec::new(), |teams| teams.iter().map(|(id, _)| *id).collect_vec())
    }

    /// Gets the teammate preferences for a specific player
    ///
    /// Retrieves the list of preferred teammates that a player specified
    /// during team formation (only relevant for non-random team assignment).
    ///
    /// # Arguments
    ///
    /// * `watcher_id` - The player whose preferences to retrieve
    ///
    /// # Returns
    ///
    /// `Some(Vec<Id>)` containing the player's preferred teammate IDs,
    /// or `None` if the player hasn't set preferences or preferences aren't used
    pub fn get_preferences(&self, watcher_id: Id) -> Option<Vec<Id>> {
        self.preferences
            .as_ref()
            .and_then(|p| p.get(&watcher_id))
            .map(std::borrow::ToOwned::to_owned)
    }
}

#[cfg(test)]
#[cfg_attr(coverage_nightly, coverage(off))]
mod tests;
