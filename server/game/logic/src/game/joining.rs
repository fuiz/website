//! Coming in: getting a name and, in a team game, a team or teammates

use super::{Game, State, SyncMessage, UpdateMessage};
use crate::{
    names::{self, NamingScheme},
    session::TunnelFinder,
    tick::Tick,
    watcher::{self, Id, Value, ValueKind, Watchers},
};

impl Game {
    /// Initiates interactions with an unassigned player
    ///
    /// This method handles the initial setup for new participants, either
    /// automatically assigning them a random name (if enabled) or prompting
    /// them to choose their own name.
    ///
    /// # Arguments
    ///
    /// * `watcher` - ID of the unassigned participant
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    pub(super) fn handle_unassigned<F: TunnelFinder>(&mut self, watcher: Id, tick: impl Tick, tunnel_finder: F) {
        if let Some(name_style) = self.options.random_names {
            // One generator for the whole loop: a replay redrawing from a fresh
            // one per attempt would diverge the moment a name collides.
            let mut rng = tick.rng();
            loop {
                let name = name_style.get_name(&mut rng);

                if self
                    .assign_player_name(watcher, &name, tick.now(), &tunnel_finder)
                    .is_ok()
                {
                    break;
                }
            }
        } else {
            Watchers::send_message(&UpdateMessage::NameChoose.into(), watcher, tunnel_finder);
        }
    }

    /// Assigns a name to a player and converts them from unassigned to player
    ///
    /// This method validates the name, assigns it to the participant, and
    /// updates their status from unassigned to player. It handles name
    /// validation and uniqueness checking.
    ///
    /// # Arguments
    ///
    /// * `watcher` - ID of the participant to assign a name to
    /// * `name` - The name to assign to the participant
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Returns
    ///
    /// * `Ok(())` if the name was assigned successfully
    /// * `Err(names::Error)` if the name is invalid or already taken
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    pub(super) fn assign_player_name<F: TunnelFinder>(
        &mut self,
        watcher: Id,
        name: &str,
        now: crate::time::Timestamp,
        tunnel_finder: F,
    ) -> Result<(), names::Error> {
        let name = self.names.set_name(watcher, name, self.options.profanity)?;

        self.watchers
            .update_watcher_value(watcher, Value::Player(watcher::PlayerValue::Individual));

        self.update_player_with_name(watcher, &name, now, tunnel_finder);

        Ok(())
    }

    /// Puts a player on a team once teams have formed, and returns its name.
    /// Whoever is still looking for that team hears of its new member; telling
    /// the player themselves is up to the caller.
    pub(super) fn give_team<F: TunnelFinder>(&mut self, player: Id, tunnel_finder: F) -> Option<String> {
        let team_manager = self.team_manager.as_mut()?;
        let name = team_manager.add_player(player, &mut self.watchers)?;
        if matches!(self.state, State::TeamDisplay) {
            for member in team_manager.team_members(player).unwrap_or_default() {
                if member != player {
                    self.send_teammates(member, &tunnel_finder);
                }
            }
        }
        Some(name)
    }

    /// Sends messages to the player about their newly assigned name
    ///
    /// This method notifies the player of their name assignment, handles team
    /// assignment if teams are enabled, and updates the waiting screen for other
    /// participants. It also sends the current game state to the newly named player.
    ///
    /// # Arguments
    ///
    /// * `watcher` - ID of the player whose name was assigned
    /// * `name` - The name that was assigned to the player
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    pub fn update_player_with_name<F: TunnelFinder>(
        &mut self,
        watcher: Id,
        name: &str,
        now: crate::time::Timestamp,
        tunnel_finder: F,
    ) {
        if let Some(name) = self.give_team(watcher, &tunnel_finder) {
            self.send_teammates(watcher, &tunnel_finder);
            Watchers::send_message(&UpdateMessage::FindTeam(&name).into(), watcher, &tunnel_finder);
        }

        Watchers::send_message(&UpdateMessage::NameAssign(name).into(), watcher, &tunnel_finder);

        self.update_player_with_options(watcher, &tunnel_finder);

        // A player joining mid-game sees the slides they missed, the same as
        // they would after a reconnect.
        Watchers::send_state(
            &SyncMessage::Recap(self.recap_entries(watcher)).into(),
            watcher,
            &tunnel_finder,
        );

        if !name.is_empty() {
            // Announce to others of user joining
            if matches!(self.state, State::WaitingScreen) {
                self.watchers.announce_specific(
                    ValueKind::Host,
                    &UpdateMessage::PlayerJoined(name).into(),
                    &tunnel_finder,
                );
            }
        }

        Watchers::send_state(
            &self.state_message(now, watcher, ValueKind::Player, &tunnel_finder),
            watcher,
            tunnel_finder,
        );
    }

    /// Resolves a `SearchTeammate` query for `watcher_id`. Sends back either
    /// [`UpdateMessage::TeammateSelected`] (exact name match, or unique
    /// substring match) or [`UpdateMessage::TeammateSuggestions`] (0 or 2+
    /// substring matches). Self-picks and over-cap selections are dropped.
    pub(super) fn handle_search_teammate<F: TunnelFinder>(&mut self, watcher_id: Id, query: &str, tunnel_finder: F) {
        let Some(team_manager) = self.team_manager.as_ref() else {
            return;
        };
        if team_manager.is_random_assignments() || !matches!(self.state, State::WaitingScreen) {
            return;
        }
        let max_selection = team_manager.optimal_size.saturating_sub(1);

        let exact = self.names.get_id(query).filter(|id| *id != watcher_id);
        let (teammate_id, name) = if let Some(id) = exact {
            (id, query.to_owned())
        } else {
            let matches = self.names.prefix_search(query, watcher_id, 5);
            if matches.len() == 1 {
                let name = matches[0].to_owned();
                let Some(id) = self.names.get_id(&name) else {
                    return;
                };
                (id, name)
            } else {
                Watchers::send_message(
                    &UpdateMessage::TeammateSuggestions { suggestions: matches }.into(),
                    watcher_id,
                    &tunnel_finder,
                );
                return;
            }
        };

        let already_selected = team_manager.has_preference(watcher_id, teammate_id);
        if !already_selected && team_manager.preference_count(watcher_id) >= max_selection {
            return;
        }
        if !already_selected && let Some(team_manager) = self.team_manager.as_mut() {
            team_manager.add_preference(watcher_id, teammate_id);
        }
        Watchers::send_message(
            &UpdateMessage::TeammateSelected { name: &name }.into(),
            watcher_id,
            &tunnel_finder,
        );
    }

    /// Removes `name` from `watcher_id`'s preference list (if present) and
    /// confirms back to the caller. Idempotent.
    pub(super) fn handle_deselect_teammate<F: TunnelFinder>(&mut self, watcher_id: Id, name: &str, tunnel_finder: F) {
        let Some(team_manager) = self.team_manager.as_ref() else {
            return;
        };
        if team_manager.is_random_assignments() || !matches!(self.state, State::WaitingScreen) {
            return;
        }
        if let Some(teammate_id) = self.names.get_id(name)
            && let Some(team_manager) = self.team_manager.as_mut()
        {
            team_manager.remove_preference(watcher_id, teammate_id);
        }
        Watchers::send_message(
            &UpdateMessage::TeammateDeselected { name }.into(),
            watcher_id,
            &tunnel_finder,
        );
    }

    /// Adds a new unassigned participant to the game and begins name assignment.
    ///
    /// # Arguments
    ///
    /// * `watcher` - Unique ID for the new participant
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    ///
    /// # Errors
    ///
    /// Returns [`watcher::Error::Locked`] if the game is locked or
    /// [`watcher::Error::MaximumPlayers`] if it is full. In either case the
    /// watcher is not added, so the caller should refuse the connection.
    pub fn add_unassigned<F: TunnelFinder>(
        &mut self,
        watcher: Id,
        tick: impl Tick,
        tunnel_finder: F,
    ) -> Result<(), watcher::Error> {
        // Someone already here keeps their name and their score.
        if self.watchers.has_watcher(watcher) {
            return self.rejoin(watcher, tick, tunnel_finder);
        }

        if self.locked {
            return Err(watcher::Error::Locked);
        }

        self.watchers.add_watcher(watcher, Value::Unassigned)?;
        self.send_presentation(watcher, &tunnel_finder);
        self.handle_unassigned(watcher, tick, tunnel_finder);

        Ok(())
    }
}
