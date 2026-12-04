use crate::network::infrastructure::constant::MAX_CONNECTION;
use crate::network::infrastructure::session::Session;
use crate::network::state::client_entry::{ActiveClient, PendingClient};
use ahash::AHashSet;
use dashmap::iter::{Iter, IterMut};
use dashmap::mapref::one::RefMut;
use dashmap::{DashMap, Entry};
use log::debug;
use std::net::IpAddr;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicUsize, Ordering};
use tokio::sync::RwLock;

pub(crate) struct RelayState {
    server: RwLock<Option<Arc<Session>>>,
    pending_id: AtomicU32,
    pending: DashMap<u32, PendingClient>,
    active: DashMap<u8, ActiveClient>,
    /// Live connections, handshaking ones included.
    connections: AtomicUsize,
    banned: RwLock<AHashSet<IpAddr>>,
    shutting_down: AtomicBool,
    opened: AtomicBool,
}

impl RelayState {
    pub fn new() -> Self {
        RelayState {
            server: RwLock::new(None),
            pending_id: AtomicU32::new(1),
            pending: DashMap::new(),
            active: DashMap::new(),
            banned: RwLock::new(AHashSet::new()),
            shutting_down: AtomicBool::new(false),
            opened: AtomicBool::new(true),
            connections: AtomicUsize::new(0),
        }
    }

    pub async fn get_server(&self) -> Option<Arc<Session>> {
        self.server.read().await.clone()
    }

    pub async fn register_server(&self, session: Arc<Session>) -> Result<(), &'static str> {
        let mut guard = self.server.write().await;
        if guard.is_some() {
            return Err("Server already exists");
        }
        *guard = Some(session);
        Ok(())
    }

    pub async fn clear_server(&self) {
        *self.server.write().await = None;
    }

    pub fn get_mut(&self, sid: u8) -> Option<RefMut<'_, u8, ActiveClient>> {
        self.active.get_mut(&sid)
    }

    /// remove `ActiveClient`
    pub fn remove(&self, sid: u8) -> Option<(u8, ActiveClient)> {
        self.active.remove(&sid)
    }

    pub fn iter(&self) -> Iter<'_, u8, ActiveClient> {
        self.active.iter()
    }

    pub fn iter_mut(&self) -> IterMut<'_, u8, ActiveClient> {
        self.active.iter_mut()
    }

    pub fn active_len(&self) -> usize {
        self.active.len()
    }

    /// load token, wraps around on overflow.
    pub fn next_token(&self) -> u32 {
        loop {
            let old = self.pending_id.fetch_add(1, Ordering::Relaxed);
            let next = old.wrapping_add(1);
            if next != 0 {
                return next;
            }
        }
    }

    pub fn open(&self, token: u32) -> Entry<'_, u32, PendingClient> {
        self.pending.entry(token)
    }

    pub fn pending_len(&self) -> usize {
        self.pending.len()
    }

    /// get `PendingCLient` with token then send permit.
    pub fn permit(&self, token: u32) {
        if let Some(mut entry) = self.pending.get_mut(&token) {
            entry.permit();
        }
    }

    /// remove `PendingClient` with token then send close.
    pub fn reject(&self, token: u32) {
        if let Some(mut entry) = self.pending.remove(&token) {
            entry.1.close();
        }
    }

    /// get `PendingClient` and send active.
    pub fn active(&self, sid: u8, token: u32) {
        if let Some(mut entry) = self.pending.get_mut(&token) {
            entry.active(sid);
        }
    }

    /// remove `PendingClient` then promote to `ActiveClient`.
    pub fn upgrade(&self, sid: u8, token: u32) -> Option<Arc<Session>> {
        let Some(entry) = self.pending.remove(&token) else {
            debug!("no pending client with token, relay may shutting down");
            return None;
        };

        let pending = entry.1;
        let client = pending.upgrade(sid)?;
        let session = client.session.clone();
        self.active.insert(sid, client);
        Some(session)
    }

    /// iter all clients and close them
    pub fn close_clients(&self) {
        self.pending.iter_mut().for_each(|mut client| {
            client.close();
        });
        self.active.iter_mut().for_each(|mut client| {
            client.close();
        });
    }

    /// remove clients without close
    pub fn clear_clients(&self) {
        self.pending.clear();
        self.active.clear();
    }

    pub fn can_accept_connect(&self) -> bool {
        self.opened.load(Ordering::Relaxed)
    }

    pub fn set_accept(&self, open: bool) {
        self.opened.store(open, Ordering::Release);
    }

    /// Reserves a connection slot: every live connection, handshaking ones
    /// included, holds one until it is dropped.
    pub fn acquire_connection(&self) -> bool {
        let previous = self.connections.fetch_add(1, Ordering::AcqRel);
        if previous >= MAX_CONNECTION as usize {
            self.connections.fetch_sub(1, Ordering::AcqRel);
            return false;
        }
        true
    }

    pub fn release_connection(&self) {
        self.connections.fetch_sub(1, Ordering::AcqRel);
    }

    pub fn connection_len(&self) -> usize {
        self.connections.load(Ordering::Acquire)
    }

    pub fn schedule_shutdown(&self) {
        self.shutting_down.store(true, Ordering::Release);
    }

    pub fn is_shutdown(&self) -> bool {
        self.shutting_down.load(Ordering::Acquire)
    }

    pub async fn is_banned(&self, ip: &IpAddr) -> bool {
        let guard = self.banned.read().await;
        guard.contains(ip)
    }

    pub async fn ban(&self, ip: IpAddr) -> bool {
        self.banned.write().await.insert(ip)
    }

    pub async fn unban(&self, ip: &IpAddr) -> bool {
        self.banned.write().await.remove(ip)
    }

    pub async fn unban_all(&self) {
        self.banned.write().await.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn connection_slots_are_bounded_and_reusable() {
        let state = RelayState::new();

        for index in 0..MAX_CONNECTION as usize {
            assert!(state.acquire_connection(), "slot {index} should be free");
        }
        assert_eq!(state.connection_len(), MAX_CONNECTION as usize);

        // Saturated: a refused slot must not stay counted.
        assert!(!state.acquire_connection());
        assert_eq!(state.connection_len(), MAX_CONNECTION as usize);

        // A released slot is handed out again.
        state.release_connection();
        assert!(state.acquire_connection());
        assert_eq!(state.connection_len(), MAX_CONNECTION as usize);
    }
}
