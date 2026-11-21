package com.scms.core.portal;

/**
 * 单点登录票据响应。
 *
 * @param ticket           一次性票据，格式为 base64url(payload).base64url(HMAC-SHA256)
 * @param expiresInSeconds 票据有效期（秒）
 */
public record SsoTicketResponse(String ticket, long expiresInSeconds) {
}
