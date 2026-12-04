use std::time::Duration;

pub(crate) const WS_BUFFER: usize = 8 * 1024;

/// 6 KB upper bound for a single frame, with 32B pad
pub(crate) const MAX_PAYLOAD_LEN: usize = 6176;

/// Double the margin
pub(crate) const WS_MAX_MESSAGE: usize = MAX_PAYLOAD_LEN * 2;

/// exclude uuid count
pub(crate) const MAX_EXCLUDES: u32 = 16;

/// Accept error retry backoff
pub(crate) const MAX_BACKOFF: Duration = Duration::from_secs(5);

/// Deadline for the WebSocket upgrade; a peer that does not finish it is dropped.
pub(crate) const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(5);

/// Deadline for close write stream.
pub(crate) const WRITE_CLOSE_TIMEOUT: Duration = Duration::from_secs(2);

/// wait `send_task`, longer then `WRITE_CLOSE_TIMEOUT`
pub(crate) const SEND_DRAIN_TIMEOUT: Duration = Duration::from_secs(3);

/// Deadline for the first binary packet (the register packet).
pub(crate) const REGISTER_TIMEOUT: Duration = Duration::from_secs(5);

pub(crate) const SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(8);

/// u8 session id space upper bound with margin
pub(crate) const MAX_SESSION: u8 = 64;
pub(crate) const MAX_CONNECTION: u16 = 256;
