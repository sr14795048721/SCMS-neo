package com.scms.core.portal;

import jakarta.annotation.PostConstruct;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.Arrays;

/**
 * 生产环境启动守卫：票据签名密钥不能沿用仓库里的开发默认值。
 *
 * <p>三个系统共享同一 HMAC 密钥，一旦生产沿用公开默认值，任何人都能伪造
 * 管理员票据直接登录云课与物资系统。这里在启动阶段直接失败，避免带病上线。</p>
 */
@Component
public class PortalSsoSecretGuard {

    private static final String DEV_DEFAULT_SECRET = "dev-portal-sso-secret-change-me";

    private final PortalSsoProperties properties;
    private final Environment environment;

    public PortalSsoSecretGuard(PortalSsoProperties properties, Environment environment) {
        this.properties = properties;
        this.environment = environment;
    }

    @PostConstruct
    void verifyProductionSecret() {
        boolean production = Arrays.stream(environment.getActiveProfiles())
                .anyMatch(profile -> "prod".equalsIgnoreCase(profile) || "production".equalsIgnoreCase(profile));
        if (production && DEV_DEFAULT_SECRET.equals(properties.getSecret())) {
            throw new IllegalStateException(
                    "生产环境必须设置 PORTAL_SSO_SECRET，且不能使用开发默认值；云课与物资系统需配置同一密钥");
        }
    }
}
