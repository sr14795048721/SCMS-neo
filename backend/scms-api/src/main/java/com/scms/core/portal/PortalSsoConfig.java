package com.scms.core.portal;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(PortalSsoProperties.class)
public class PortalSsoConfig {
}
