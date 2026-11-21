package com.scms.core.portal;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 门户单点登录（SSO）配置。
 *
 * <p>票据使用 HMAC-SHA256 签名，SCMS、修远云课、物资系统三方共享同一 secret，
 * 票据一次性有效，默认 60 秒。</p>
 */
@ConfigurationProperties(prefix = "scms.portal.sso")
public class PortalSsoProperties {

    private String secret = "dev-portal-sso-secret-change-me";
    private long ticketTtlSeconds = 60;

    public String getSecret() {
        return secret;
    }

    public void setSecret(String secret) {
        this.secret = secret;
    }

    public long getTicketTtlSeconds() {
        return ticketTtlSeconds;
    }

    public void setTicketTtlSeconds(long ticketTtlSeconds) {
        this.ticketTtlSeconds = ticketTtlSeconds;
    }
}
