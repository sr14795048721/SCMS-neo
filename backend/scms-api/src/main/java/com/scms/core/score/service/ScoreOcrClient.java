package com.scms.core.score.service;

import com.scms.core.ai.client.SiliconFlowAiClient;
import com.scms.core.ai.client.SiliconFlowChatCompletionResponse;
import com.scms.core.ai.client.SiliconFlowVisionCompletionRequest;
import com.scms.core.ai.config.AiProperties;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.net.URI;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;

@Service
public class ScoreOcrClient {

    private static final Logger log = LoggerFactory.getLogger(ScoreOcrClient.class);
    private static final String UNAVAILABLE_MESSAGE = "ocr service unavailable";
    private static final String SYSTEM_PROMPT = """
            You are an OCR assistant. Extract every line of text from the image exactly as it appears.
            Output one line per text line, no numbering, no bullets, no explanation, no markdown.
            """;
    private static final String LOCAL_PROVIDER = "local";

    private final SiliconFlowAiClient aiClient;
    private final AiProperties properties;
    private final RestClient restClient;

    public ScoreOcrClient(SiliconFlowAiClient aiClient, AiProperties properties) {
        this.aiClient = aiClient;
        this.properties = properties;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout((int) Duration.ofSeconds(10).toMillis());
        factory.setReadTimeout(Duration.ofSeconds(Math.max(5, properties.getTimeoutSeconds())));
        this.restClient = RestClient.builder().requestFactory(factory).build();
    }

    public List<String> recognize(byte[] imageBytes, String contentType) {
        if (LOCAL_PROVIDER.equalsIgnoreCase(properties.getOcrProvider())) {
            return recognizeViaLocalHttp(imageBytes);
        }

        if (!properties.isOcrConfigured()) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
        }

        String mimeType = contentType == null || contentType.isBlank() ? "image/jpeg" : contentType.trim();
        String dataUrl = "data:" + mimeType + ";base64," + Base64.getEncoder().encodeToString(imageBytes);

        try {
            SiliconFlowChatCompletionResponse response = aiClient.createVisionCompletion(
                    new SiliconFlowVisionCompletionRequest(
                            properties.getOcrModel().trim(),
                            List.of(new SiliconFlowVisionCompletionRequest.Message(
                                    "user",
                                    List.of(
                                            new SiliconFlowVisionCompletionRequest.Content("text", SYSTEM_PROMPT, null),
                                            new SiliconFlowVisionCompletionRequest.Content(
                                                    "image_url", null, new SiliconFlowVisionCompletionRequest.ImageUrl(dataUrl)
                                            )
                                    )
                            ))
                    )
            );
            return parseLines(extractContent(response));
        } catch (BusinessException exception) {
            throw exception;
        } catch (RestClientResponseException exception) {
            log.warn("SCMS score OCR upstream failed model={} status={}",
                    properties.getOcrModel(), exception.getStatusCode().value());
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
        } catch (RuntimeException exception) {
            log.error("SCMS score OCR request failed model={}", properties.getOcrModel(), exception);
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
        }
    }

    private List<String> recognizeViaLocalHttp(byte[] imageBytes) {
        String url = properties.getOcrLocalUrl();
        if (url == null || url.isBlank()) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
        }
        try {
            LocalOcrResponse response = restClient.post()
                    .uri(URI.create(url.trim()))
                    .contentType(MediaType.APPLICATION_OCTET_STREAM)
                    .body(imageBytes)
                    .retrieve()
                    .body(LocalOcrResponse.class);
            if (response == null || response.lines() == null || response.lines().isEmpty()) {
                log.warn("SCMS score OCR local service returned no lines url={}", url);
                throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
            }
            return response.lines();
        } catch (BusinessException exception) {
            throw exception;
        } catch (RestClientResponseException exception) {
            log.warn("SCMS score OCR local service failed url={} status={}", url, exception.getStatusCode().value());
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
        } catch (RuntimeException exception) {
            log.error("SCMS score OCR local service unreachable url={}", url, exception);
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
        }
    }

    private record LocalOcrResponse(List<String> lines) {
    }

    private String extractContent(SiliconFlowChatCompletionResponse response) {
        if (response == null || response.choices() == null || response.choices().isEmpty()) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
        }
        SiliconFlowChatCompletionResponse.Choice choice = response.choices().get(0);
        String content = choice.message() == null || choice.message().content() == null
                ? ""
                : choice.message().content().trim();
        if (content.isBlank()) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, UNAVAILABLE_MESSAGE);
        }
        return content;
    }

    static List<String> parseLines(String content) {
        String normalized = content == null ? "" : content.replace("\r\n", "\n").replace('\r', '\n');
        normalized = normalized.replace("```", "").trim();

        List<String> lines = new ArrayList<>();
        for (String rawLine : normalized.split("\n")) {
            String line = rawLine.trim();
            if (line.isEmpty()) {
                continue;
            }
            line = line.replaceFirst("^(?:[-*•·]|\\d+[.、)）:：])\\s*", "").trim();
            if (line.isEmpty()) {
                continue;
            }
            lines.add(line);
        }
        return lines;
    }
}
