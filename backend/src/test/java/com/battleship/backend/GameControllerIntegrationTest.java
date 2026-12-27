package com.battleship.backend;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
class GameControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void createJoinStartAndPollFlowViaRest() throws Exception {
        MvcResult createResult = mockMvc.perform(post("/api/games")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"playerName":"Kapitän A","gridSize":12,"maxPlayers":4,"stormEnabled":true}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.roomCode").isNotEmpty())
                .andExpect(jsonPath("$.playerId").isNotEmpty())
                .andReturn();

        JsonNode created = objectMapper.readTree(createResult.getResponse().getContentAsString());
        String roomCode = created.get("roomCode").asText();
        String p1Id = created.get("playerId").asText();

        // Cannot start with 1 player
        mockMvc.perform(post("/api/games/{code}/start", roomCode)
                        .param("playerId", p1Id))
                .andExpect(status().isBadRequest());

        // Second player joins
        MvcResult joinResult = mockMvc.perform(post("/api/games/{code}/join", roomCode)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"playerName":"Kapitän B"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state.players.length()").value(2))
                .andReturn();

        String p2Id = objectMapper.readTree(joinResult.getResponse().getContentAsString())
                .get("playerId").asText();

        // Start placement
        mockMvc.perform(post("/api/games/{code}/start", roomCode)
                        .param("playerId", p1Id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phase").value("PLACEMENT"))
                .andExpect(jsonPath("$.myShips.length()").value(3))
                .andExpect(jsonPath("$.timerDurationSeconds").value(60))
                .andExpect(jsonPath("$.timerRemainingMs").isNumber())
                .andExpect(jsonPath("$.placementNotice").doesNotExist());

        // Ready up both players -> IN_PROGRESS
        mockMvc.perform(post("/api/games/{code}/placement/ready", roomCode)
                        .param("playerId", p1Id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"ready":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phase").value("PLACEMENT"));

        mockMvc.perform(post("/api/games/{code}/placement/ready", roomCode)
                        .param("playerId", p2Id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"ready":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phase").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.currentTurnPlayerId").value(p1Id))
                .andExpect(jsonPath("$.timerDurationSeconds").value(30))
                .andExpect(jsonPath("$.timerRemainingMs").isNumber());

        // Poll state
        mockMvc.perform(get("/api/games/{code}", roomCode)
                        .param("playerId", p1Id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roundNumber").value(1));
    }
}
