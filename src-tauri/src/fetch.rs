use std::io::Read;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, ToSocketAddrs};
use std::time::Duration;

use serde::Serialize;
use url::Url;

const MAX_RESPONSE_BYTES: usize = 10 * 1024 * 1024;
const MAX_REDIRECT_HOPS: usize = 5;
const REQUEST_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchPagePayload {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<u16>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub final_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub html: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

fn is_global_ipv4(ip: Ipv4Addr) -> bool {
    let octets = ip.octets();
    let is_cgnat = octets[0] == 100 && (octets[1] & 0b1100_0000) == 64;
    let is_benchmark = octets[0] == 198 && (octets[1] == 18 || octets[1] == 19);
    let is_reserved = octets[0] >= 240;
    !(ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_broadcast()
        || ip.is_documentation()
        || ip.is_unspecified()
        || ip.is_multicast()
        || octets[0] == 0
        || is_cgnat
        || is_benchmark
        || is_reserved)
}

fn is_global_ipv6(ip: Ipv6Addr) -> bool {
    let segs = ip.segments();
    let is_unique_local = (segs[0] & 0xfe00) == 0xfc00;
    let is_unicast_link_local = (segs[0] & 0xffc0) == 0xfe80;
    let is_doc = segs[0] == 0x2001 && segs[1] == 0x0db8;
    if let Some(v4) = ip.to_ipv4_mapped() {
        return is_global_ipv4(v4);
    }
    !(ip.is_loopback()
        || ip.is_unspecified()
        || ip.is_multicast()
        || is_unique_local
        || is_unicast_link_local
        || is_doc)
}

pub fn is_public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => is_global_ipv4(v4),
        IpAddr::V6(v6) => is_global_ipv6(v6),
    }
}

pub fn validate_public_url(raw_url: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw_url.trim())
        .map_err(|err| format!("Invalid recipe URL: {err}"))?;
    let scheme = parsed.scheme();
    if scheme != "http" && scheme != "https" {
        return Err("Only public http and https URLs can be imported.".to_string());
    }
    let host = parsed
        .host_str()
        .ok_or_else(|| "URL must contain a valid hostname.".to_string())?;
    let port = parsed
        .port_or_known_default()
        .ok_or_else(|| "URL must have a valid port.".to_string())?;
    if let Ok(literal_ip) = host.trim_matches(['[', ']']).parse::<IpAddr>() {
        if !is_public_ip(literal_ip) {
            return Err("Blocked non-public IP address.".to_string());
        }
        return Ok(parsed);
    }
    let addrs = (host, port)
        .to_socket_addrs()
        .map_err(|err| format!("Unable to resolve host: {err}"))?;
    let mut found_any = false;
    for addr in addrs {
        found_any = true;
        if !is_public_ip(addr.ip()) {
            return Err("Blocked non-public IP address.".to_string());
        }
    }
    if !found_any {
        return Err("Unable to resolve host.".to_string());
    }
    Ok(parsed)
}

fn read_response_body(resp: ureq::Response) -> Result<(u16, String), String> {
    let status = resp.status();
    let mut reader = resp.into_reader().take((MAX_RESPONSE_BYTES + 1) as u64);
    let mut buf = Vec::new();
    reader
        .read_to_end(&mut buf)
        .map_err(|err| format!("Failed reading webpage response: {err}"))?;
    if buf.len() > MAX_RESPONSE_BYTES {
        buf.truncate(MAX_RESPONSE_BYTES);
    }
    let html = String::from_utf8_lossy(&buf).into_owned();
    Ok((status, html))
}

pub fn fetch_public_page(raw_url: &str) -> FetchPagePayload {
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(12))
        .timeout(Duration::from_secs(20))
        .redirects(0)
        .build();

    let mut current_url = raw_url.trim().to_string();
    for _ in 0..MAX_REDIRECT_HOPS {
        let parsed = match validate_public_url(&current_url) {
            Ok(url) => url,
            Err(error) => {
                return FetchPagePayload {
                    ok: false,
                    status: None,
                    final_url: None,
                    html: None,
                    error: Some(error),
                };
            }
        };

        let req = agent
            .get(parsed.as_str())
            .set("User-Agent", REQUEST_USER_AGENT)
            .set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
            .set("Accept-Language", "en-US,en;q=0.9");

        match req.call() {
            Ok(resp) => {
                let status = resp.status();
                if matches!(status, 301 | 302 | 303 | 307 | 308) {
                    if let Some(loc) = resp.header("Location") {
                        if let Ok(next_url) = parsed.join(loc) {
                            current_url = next_url.to_string();
                            continue;
                        }
                    }
                }
                return match read_response_body(resp) {
                    Ok((code, html)) => FetchPagePayload {
                        ok: (200..300).contains(&code),
                        status: Some(code),
                        final_url: Some(parsed.to_string()),
                        html: Some(html),
                        error: if (200..300).contains(&code) {
                            None
                        } else {
                            Some(format!("HTTP {code}"))
                        },
                    },
                    Err(error) => FetchPagePayload {
                        ok: false,
                        status: None,
                        final_url: Some(parsed.to_string()),
                        html: None,
                        error: Some(error),
                    },
                };
            }
            Err(ureq::Error::Status(code, resp)) => {
                if matches!(code, 301 | 302 | 303 | 307 | 308) {
                    if let Some(loc) = resp.header("Location") {
                        if let Ok(next_url) = parsed.join(loc) {
                            current_url = next_url.to_string();
                            continue;
                        }
                    }
                }
                let html = read_response_body(resp).ok().map(|pair| pair.1);
                return FetchPagePayload {
                    ok: false,
                    status: Some(code),
                    final_url: Some(parsed.to_string()),
                    html,
                    error: Some(format!("HTTP {code}")),
                };
            }
            Err(ureq::Error::Transport(err)) => {
                return FetchPagePayload {
                    ok: false,
                    status: None,
                    final_url: Some(parsed.to_string()),
                    html: None,
                    error: Some(format!("Network error: {err}")),
                };
            }
        }
    }

    FetchPagePayload {
        ok: false,
        status: None,
        final_url: Some(current_url),
        html: None,
        error: Some("Too many redirects".to_string()),
    }
}

pub fn fetch_public_image(raw_url: &str) -> Result<(String, Vec<u8>), String> {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(10))
        .redirects(0)
        .resolver(|address: &str| {
            let addresses: Vec<_> = address.to_socket_addrs()?.collect();
            if addresses.is_empty() || addresses.iter().any(|addr| !is_public_ip(addr.ip())) {
                return Err(std::io::Error::new(
                    std::io::ErrorKind::PermissionDenied,
                    "Blocked non-public image host",
                ));
            }
            Ok(addresses)
        })
        .build();
    let mut url = Url::parse(raw_url).map_err(|error| error.to_string())?;
    for _ in 0..MAX_REDIRECT_HOPS {
        if !matches!(url.scheme(), "https" | "http")
            || !matches!(url.port_or_known_default(), Some(80 | 443))
            || !url.username().is_empty()
            || url.password().is_some()
        {
            return Err("Unsupported image URL".to_string());
        }
        let response = agent
            .get(url.as_str())
            .set("User-Agent", REQUEST_USER_AGENT)
            .set("Accept", "image/webp,image/png,image/jpeg,image/gif")
            .call()
            .map_err(|error| error.to_string())?;
        if matches!(response.status(), 301 | 302 | 303 | 307 | 308) {
            let location = response.header("Location").ok_or("Missing image redirect")?;
            url = url.join(location).map_err(|error| error.to_string())?;
            continue;
        }
        let mime = response
            .header("Content-Type")
            .unwrap_or("")
            .split(';')
            .next()
            .unwrap_or("")
            .trim()
            .to_ascii_lowercase();
        if !(200..300).contains(&response.status())
            || !matches!(
                mime.as_str(),
                "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/avif"
            )
        {
            return Err("Unsupported photo type".to_string());
        }
        let mut bytes = Vec::new();
        response
            .into_reader()
            .take((MAX_RESPONSE_BYTES + 1) as u64)
            .read_to_end(&mut bytes)
            .map_err(|error| error.to_string())?;
        if bytes.len() > MAX_RESPONSE_BYTES {
            return Err("Photo exceeds download limit".to_string());
        }
        return Ok((mime, bytes));
    }
    Err("Too many image redirects".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_file_and_loopback_urls() {
        assert!(validate_public_url("file:///etc/hosts").is_err());
        assert!(validate_public_url("http://127.0.0.1:8080/secret").is_err());
        assert!(validate_public_url("http://10.0.0.1/internal").is_err());
        assert!(validate_public_url("http://[::1]/local").is_err());
    }
}
