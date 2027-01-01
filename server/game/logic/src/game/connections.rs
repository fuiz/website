//! Dropping off, coming back and being removed

use fuiz_protocol::game::{JoinError, MetainfoMessage};

use super::{Game, Reconnect, State, SyncMessage, UpdateMessage};
use crate::{
    session::TunnelFinder,
    tick::Tick,
    watcher::{self, Id, PlayerValue, Value, ValueKind, Watchers},
};

impl Game {
    /// Forcibly remove a participant from the game.
    ///
    /// Unlike [`Self::watcher_left`], the participant cannot reconnect: their
    /// id is dropped from the watcher mapping and their name is freed. A
    /// [`UpdateMessage::Kicked`] is delivered before the tunnel is closed so
    /// the client can react. The host cannot be kicked.
    pub fn kick_watcher<F: TunnelFinder>(&mut self, watcher_id: Id, tunnel_finder: F) {
        let kind = match self.watchers.get_watcher_value_ref(watcher_id).map(Value::kind) {
            Some(ValueKind::Host) | None => return,
            Some(kind) => kind,
        };

        // Someone who had already dropped off is out of the tallies and off the
        // host's lobby, and must not be taken off twice.
        if matches!(kind, ValueKind::Player) && self.watchers.is_live(watcher_id) {
            if let State::Slide(current_slide) = &mut self.state {
                current_slide.state.mark_watcher_left(watcher_id);
            }
            if matches!(self.state, State::WaitingScreen)
                && let Some(name) = self.names.get_name(&watcher_id)
            {
                self.watchers.announce_specific(
                    ValueKind::Host,
                    &UpdateMessage::PlayerLeft(name).into(),
                    &tunnel_finder,
                );
            }
        }

        Watchers::send_message(&UpdateMessage::Kicked.into(), watcher_id, &tunnel_finder);
        Watchers::remove_watcher_session(watcher_id, &tunnel_finder);

        if let State::Slide(current_slide) = &mut self.state {
            current_slide.state.forget_answer(watcher_id);
        }
        self.leaderboard.remove(watcher_id);

        if let Some(team_manager) = &mut self.team_manager {
            // A team keeps the points of someone removed, and with them the
            // answer that earned them.
            if let Some(team) = team_manager.get_team(watcher_id) {
                for recap in &mut self.recap {
                    let given = [team, watcher_id]
                        .into_iter()
                        .filter_map(|id| recap.answers.remove(&id))
                        .min_by_key(|given| given.answered_at);
                    if let Some(given) = given {
                        recap.answers.insert(team, given);
                    }
                }
            }
            let team = team_manager.team_members(watcher_id).unwrap_or_default();
            team_manager.remove_player(watcher_id);
            if matches!(self.state, State::TeamDisplay) {
                for member in team {
                    if member != watcher_id {
                        self.send_teammates(member, &tunnel_finder);
                    }
                }
            }
        }
        self.names.remove_name(&watcher_id);
        self.watchers.remove_watcher(watcher_id);
    }

    /// Notify the game that a watcher's underlying session is gone.
    ///
    /// Drops them from the watcher live set and updates the active slide's
    /// answer tally so subsequent O(1) "all answered" checks stay correct.
    /// The watcher's role is preserved in `mapping` so they can reconnect via
    /// [`Self::update_session`].
    pub fn watcher_left<F: TunnelFinder>(&mut self, watcher_id: Id, tunnel_finder: F) {
        if !self.watchers.is_live(watcher_id) {
            return;
        }
        let kind = self.watchers.get_watcher_value_ref(watcher_id).map(Value::kind);
        if matches!(kind, Some(ValueKind::Unassigned)) {
            // Nothing to keep for a page that never gave a name. Kept, each one
            // would take up a player's place for the rest of the game.
            self.watchers.remove_watcher(watcher_id);
            return;
        }
        if matches!(kind, Some(ValueKind::Player)) {
            if let State::Slide(current_slide) = &mut self.state {
                current_slide.state.mark_watcher_left(watcher_id);
            }
            if matches!(self.state, State::WaitingScreen)
                && let Some(name) = self.names.get_name(&watcher_id)
            {
                self.watchers.announce_specific(
                    ValueKind::Host,
                    &UpdateMessage::PlayerLeft(name).into(),
                    &tunnel_finder,
                );
            }
        }
        self.watchers.watcher_left(watcher_id);
    }

    /// Whether nobody at all is connected, host included.
    pub fn is_deserted<F: TunnelFinder>(&self, tunnel_finder: F) -> bool {
        self.watchers.iter_kinds(tunnel_finder).next().is_none()
    }

    /// Updates the session associated with a participant (for reconnection)
    ///
    /// This method handles participant reconnection by updating their session
    /// and sending them the current game state. It handles different participant
    /// types appropriately and manages locked game states.
    ///
    /// # Arguments
    ///
    /// * `watcher_id` - ID of the participant reconnecting
    /// * `tunnel_finder` - Function to find communication tunnels for participants
    ///
    /// # Type Parameters
    ///
    /// * `T` - Type implementing the Tunnel trait for participant communication
    /// * `F` - Function type for finding tunnels by participant ID
    pub fn update_session<F: TunnelFinder>(&mut self, watcher_id: Id, tick: impl Tick, tunnel_finder: F) -> Reconnect {
        // Cheap kind probe: Copy value, borrow ends on this line.
        let Some(kind) = self.watchers.get_watcher_value_ref(watcher_id).map(Value::kind) else {
            return Reconnect::NotFound;
        };

        // Reconnection: re-add to the live set and let the active slide put
        // any prior answer back into its live-answered tally. A phone often
        // reconnects before its old connection is seen to close; it never left
        // the tally then, so adding it back would count it twice.
        let was_live = self.watchers.is_live(watcher_id);
        self.watchers.watcher_returned(watcher_id);
        if !was_live
            && matches!(kind, ValueKind::Player)
            && let State::Slide(current_slide) = &mut self.state
        {
            current_slide.state.mark_watcher_returned(watcher_id);
        }

        // Teams form from whoever is connected, so a player who was away then
        // still needs one.
        if self.watchers.get_watcher_value_ref(watcher_id) == Some(&Value::Player(PlayerValue::Individual)) {
            self.give_team(watcher_id, &tunnel_finder);
        }

        self.send_presentation(watcher_id, &tunnel_finder);

        // Re-fetch as a ref now that mutations are done, with no clone.
        let Some(watcher_value) = self.watchers.get_watcher_value_ref(watcher_id) else {
            return Reconnect::NotFound;
        };

        match watcher_value {
            Value::Host => {
                Watchers::send_state(
                    &self.state_message(tick.now(), watcher_id, watcher_value.kind(), &tunnel_finder),
                    watcher_id,
                    &tunnel_finder,
                );
                Watchers::send_state(
                    &SyncMessage::Metainfo(MetainfoMessage::Host {
                        locked: self.locked,
                        teams: self.team_manager.is_some(),
                        auto_advance: self.auto_advance_status(tick.now()),
                    })
                    .into(),
                    watcher_id,
                    tunnel_finder,
                );
            }
            Value::Player(player_value) => {
                if let PlayerValue::Team { team_name, team_id: _ } = player_value {
                    self.send_teammates(watcher_id, &tunnel_finder);
                    Watchers::send_message(&UpdateMessage::FindTeam(team_name).into(), watcher_id, &tunnel_finder);
                }
                let player_name = self.names.get_name(&watcher_id).unwrap_or_default().to_owned();
                Watchers::send_message(
                    &UpdateMessage::NameAssign(&player_name).into(),
                    watcher_id,
                    &tunnel_finder,
                );
                if !was_live && matches!(self.state, State::WaitingScreen) {
                    self.watchers.announce_specific(
                        ValueKind::Host,
                        &UpdateMessage::PlayerJoined(&player_name).into(),
                        &tunnel_finder,
                    );
                }
                self.update_player_with_options(watcher_id, &tunnel_finder);
                Watchers::send_state(
                    &SyncMessage::Recap(self.recap_entries(watcher_id)).into(),
                    watcher_id,
                    &tunnel_finder,
                );
                Watchers::send_state(
                    &self.state_message(tick.now(), watcher_id, ValueKind::Player, &tunnel_finder),
                    watcher_id,
                    &tunnel_finder,
                );
            }
            Value::Unassigned if self.locked => {
                Watchers::send_message(
                    &UpdateMessage::CannotJoin(JoinError::Locked).into(),
                    watcher_id,
                    tunnel_finder,
                );
            }
            Value::Unassigned => {
                self.handle_unassigned(watcher_id, tick, &tunnel_finder);
            }
        }

        Reconnect::Reclaimed
    }

    /// Re-attach a connection to the game under `watcher_id`.
    ///
    /// Reclaims the existing watcher when one still holds the id; otherwise
    /// (e.g. after a kick) admits a fresh unassigned participant under the same
    /// id so the client is prompted to pick a name instead of being stranded
    /// with no instructions. The id's origin, a server-assigned value or a
    /// client-supplied routing tag, stays the transport's concern.
    ///
    /// Reclaiming an existing watcher always succeeds.
    ///
    /// # Errors
    ///
    /// Returns the fresh-admission error (the game is locked or at maximum
    /// players) so callers can close the connection, matching how a brand-new
    /// join is handled. Reclaiming an existing watcher never errors.
    pub fn rejoin<F: TunnelFinder>(
        &mut self,
        watcher_id: Id,
        tick: impl Tick,
        tunnel_finder: F,
    ) -> Result<(), watcher::Error> {
        if matches!(
            self.update_session(watcher_id, tick, &tunnel_finder),
            Reconnect::NotFound
        ) {
            self.add_unassigned(watcher_id, tick, tunnel_finder)
        } else {
            Ok(())
        }
    }
}
