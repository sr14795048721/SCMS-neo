package com.scms.core.score.service;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ScoreOcrClientTest {

    @Test
    void parseLinesShouldStripNumberingAndBlankLines() {
        List<String> lines = ScoreOcrClient.parseLines("""
                1. 张三
                2、李四
                - 王五
                ```
                """);

        assertEquals(List.of("张三", "李四", "王五"), lines);
    }

    @Test
    void parseLinesShouldHandleEmptyContent() {
        assertEquals(List.of(), ScoreOcrClient.parseLines("  \n  "));
        assertEquals(List.of(), ScoreOcrClient.parseLines(null));
    }
}
