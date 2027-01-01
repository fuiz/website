//! What the host can ask for about the players: who said what, and who is on
//! which team

use itertools::Itertools;

use super::{Game, PlayerResponse, State, TeamMember, TeamRoster, UpdateMessage};
use crate::{
    session::TunnelFinder,
    teams,
    watcher::{Id, Value, ValueKind, Watchers},
};

impl Game {
    /// Answer the host's request for who said what on the current slide.
    ///
    /// Names come from the game's table and the answers from the slide, so this
    /// is the only place the two can be joined. Sorted by name because a host
    /// scanning for one player shouldn't have to hunt.
    ///
    /// Sent whole. One row per player, however many entries that player
    /// submitted, so the game's player ceiling already bounds the payload, and
    /// it goes to the host's own socket rather than to the room.
    pub(super) fn send_player_responses<F: TunnelFinder>(&self, host_id: Id, tunnel_finder: F) {
        let State::Slide(current_slide) = &self.state else {
            return;
        };

        let mut responses = current_slide
            .state
            .player_answers()
            .into_iter()
            .filter_map(|(id, answer)| {
                self.names.get_name(&id).map(|name| PlayerResponse {
                    name,
                    answer,
                    brainstorm: current_slide.state.brainstorm(id),
                })
            })
            .collect_vec();
        responses.sort_unstable_by(|a, b| a.name.cmp(b.name));

        Watchers::send_message(
            &UpdateMessage::PlayerResponses(responses).into(),
            host_id,
            tunnel_finder,
        );
    }

    /// Answers [`super::IncomingHostMessage::RequestTeamRosters`] with every team and
    /// who is on it. Empty for a game that is not in team mode, or whose teams
    /// have not formed yet — an empty list is something the host's screen can
    /// render, where silence is indistinguishable from a lost message.
    ///
    /// Takes `&self`: this is a query and changes nothing, which is what lets
    /// the socket layer answer it without writing an entry to the log.
    /// Callers reaching this directly skip the kind check in
    /// [`Self::receive_message`], so it is repeated here.
    pub fn send_team_rosters<F: TunnelFinder>(&self, host_id: Id, tunnel_finder: F) {
        if !matches!(
            self.watchers.get_watcher_value_ref(host_id).map(Value::kind),
            Some(ValueKind::Host)
        ) {
            return;
        }

        let rosters = self
            .team_manager
            .as_ref()
            .and_then(teams::TeamManager::rosters)
            .map_or_default(|teams| {
                teams
                    .map(|(name, members)| TeamRoster {
                        name,
                        members: members
                            .iter()
                            .map(|&id| TeamMember {
                                name: self.names.get_name_or_unknown(&id),
                                connected: Watchers::is_alive(id, &tunnel_finder),
                            })
                            .collect(),
                    })
                    .collect_vec()
            });

        Watchers::send_message(&UpdateMessage::TeamRosters(rosters).into(), host_id, tunnel_finder);
    }
}
