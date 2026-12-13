package com.scms.core.ai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "scms.ai")
public class AiProperties {

    private boolean enabled = true;
    private String baseUrl = "https://api.siliconflow.cn";
    private String apiKey = "";
    private String model = "Pro/deepseek-ai/DeepSeek-V3.1-Terminus";
    private String ocrModel = "Qwen/Qwen2.5-VL-32B-Instruct";
    private String ocrProvider = "siliconflow";
    private String ocrLocalUrl = "http://127.0.0.1:18090/ocr";
    private String systemPrompt = "You are a helpful assistant";
    private int timeoutSeconds = 60;

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public String getModel() {
        return model;
    }

    public void setModel(String model) {
        this.model = model;
    }

    public String getOcrModel() {
        return ocrModel;
    }

    public void setOcrModel(String ocrModel) {
        this.ocrModel = ocrModel;
    }

    public String getOcrProvider() {
        return ocrProvider;
    }

    public void setOcrProvider(String ocrProvider) {
        this.ocrProvider = ocrProvider;
    }

    public String getOcrLocalUrl() {
        return ocrLocalUrl;
    }

    public void setOcrLocalUrl(String ocrLocalUrl) {
        this.ocrLocalUrl = ocrLocalUrl;
    }

    public String getSystemPrompt() {
        return systemPrompt;
    }

    public void setSystemPrompt(String systemPrompt) {
        this.systemPrompt = systemPrompt;
    }

    public int getTimeoutSeconds() {
        return timeoutSeconds;
    }

    public void setTimeoutSeconds(int timeoutSeconds) {
        this.timeoutSeconds = timeoutSeconds;
    }

    public boolean isConfigured() {
        return enabled
                && !baseUrl.isBlank()
                && !apiKey.isBlank()
                && !model.isBlank()
                && !systemPrompt.isBlank()
                && timeoutSeconds > 0;
    }

    public boolean isOcrConfigured() {
        return enabled
                && !baseUrl.isBlank()
                && !apiKey.isBlank()
                && !ocrModel.isBlank()
                && timeoutSeconds > 0;
    }
}
