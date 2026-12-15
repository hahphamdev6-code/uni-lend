package com.unilend.backend.controller;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDate;
import java.time.ZoneId;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = {
        "app.jwt.secret=dW5pbGVuZC10ZXN0LWp3dC1zZWNyZXQta2V5LWF0LWxlYXN0LTMyLWJ5dGVz",
        "spring.datasource.url=jdbc:h2:mem:exchange-integration;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.hibernate.ddl-auto=validate",
        "spring.jpa.show-sql=false"
})
class ExchangeRequestIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();
    }

    @Test
    @DisplayName("End-to-end: Đăng đồ trao đổi, đề nghị, duyệt (tự động từ chối cạnh tranh), hoàn tất trao đổi")
    void fullExchangeLifecycle() throws Exception {
        String ownerToken = registerAndGetToken("ex-owner@example.test", "Owner Exchange");
        String requester1Token = registerAndGetToken("ex-req1@example.test", "Requester One");
        String requester2Token = registerAndGetToken("ex-req2@example.test", "Requester Two");
        String strangerToken = registerAndGetToken("ex-stranger@example.test", "Stranger");

        // 1. Owner tạo item chỉ trao đổi (EXCHANGE, giá = 0)
        long targetItemId = createItem(ownerToken, """
                {
                  "title": "Giáo trình Giải tích 1",
                  "description": "Sách mới 95%",
                  "pricePerDay": 0,
                  "securityDeposit": 0,
                  "listingType": "EXCHANGE",
                  "desiredExchangeItem": "Giáo trình Vật lý đại cương hoặc máy tính Casio"
                }
                """);

        // Kiểm tra không thể gửi yêu cầu mượn cho đồ chỉ EXCHANGE
        LocalDate tomorrow = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1);
        mockMvc.perform(post("/api/loan-requests")
                        .header("Authorization", "Bearer " + requester1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itemId":%d,"borrowFrom":"%s","dueDate":"%s"}
                                """.formatted(targetItemId, tomorrow, tomorrow.plusDays(2))))
                .andExpect(status().isBadRequest());

        // Kiểm tra lọc theo listingType=EXCHANGE
        mockMvc.perform(get("/api/items").param("listingType", "EXCHANGE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].id").value(targetItemId))
                .andExpect(jsonPath("$.data.content[0].listingType").value("EXCHANGE"))
                .andExpect(jsonPath("$.data.content[0].desiredExchangeItem").value("Giáo trình Vật lý đại cương hoặc máy tính Casio"));

        // 2. Requester 1 đăng món đồ của mình để đem ra trao đổi
        long offeredItemId = createItem(requester1Token, """
                {
                  "title": "Máy tính Casio FX-580VNX",
                  "description": "Còn hoạt động tốt",
                  "listingType": "BOTH"
                }
                """);

        // Owner không thể tự trao đổi với đồ của chính mình
        mockMvc.perform(post("/api/exchange-requests")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetItemId":%d,"offeredItemTitle":"Đồ tự trao đổi"}
                                """.formatted(targetItemId)))
                .andExpect(status().isBadRequest());

        // 3. Requester 1 gửi đề nghị trao đổi bằng offeredItemId
        String ex1Res = mockMvc.perform(post("/api/exchange-requests")
                        .header("Authorization", "Bearer " + requester1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "targetItemId": %d,
                                  "offeredItemId": %d,
                                  "note": "Hẹn gặp tại thư viện Tạ Quang Bửu"
                                }
                                """.formatted(targetItemId, offeredItemId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andExpect(jsonPath("$.data.offeredItem.id").value(offeredItemId))
                .andReturn().getResponse().getContentAsString();
        long ex1Id = ((Integer) JsonPath.read(ex1Res, "$.data.id")).longValue();

        // Không thể gửi trùng đề nghị PENDING cho cùng món đồ
        mockMvc.perform(post("/api/exchange-requests")
                        .header("Authorization", "Bearer " + requester1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetItemId":%d,"offeredItemTitle":"Sách khác"}
                                """.formatted(targetItemId)))
                .andExpect(status().isConflict());

        // 4. Requester 2 gửi đề nghị trao đổi bằng món đồ nhập tay (offeredItemTitle)
        String ex2Res = mockMvc.perform(post("/api/exchange-requests")
                        .header("Authorization", "Bearer " + requester2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "targetItemId": %d,
                                  "offeredItemTitle": "Giáo trình Vật lý đại cương tập 1",
                                  "offeredItemDescription": "Sách sạch đẹp không ghi chép"
                                }
                                """.formatted(targetItemId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("PENDING"))
                .andReturn().getResponse().getContentAsString();
        long ex2Id = ((Integer) JsonPath.read(ex2Res, "$.data.id")).longValue();

        // Stranger không có quyền xem chi tiết hoặc duyệt
        mockMvc.perform(get("/api/exchange-requests/" + ex1Id)
                        .header("Authorization", "Bearer " + strangerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/exchange-requests/" + ex1Id + "/approve")
                        .header("Authorization", "Bearer " + requester1Token))
                .andExpect(status().isForbidden());

        // 5. Owner duyệt đề nghị 1 -> đề nghị 2 tự động REJECTED
        mockMvc.perform(patch("/api/exchange-requests/" + ex1Id + "/approve")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));

        mockMvc.perform(get("/api/exchange-requests/" + ex2Id)
                        .header("Authorization", "Bearer " + requester2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REJECTED"));

        // 6. Owner xác nhận hoàn tất trao đổi -> cả 2 món đồ chuyển sang UNAVAILABLE
        mockMvc.perform(patch("/api/exchange-requests/" + ex1Id + "/complete")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));

        mockMvc.perform(get("/api/items/" + targetItemId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UNAVAILABLE"));

        mockMvc.perform(get("/api/items/" + offeredItemId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("UNAVAILABLE"));
    }

    @Test
    @DisplayName("Hủy và từ chối đề nghị trao đổi, chặn trao đổi món đồ chỉ LEND")
    void cancelRejectAndLendOnlyGuard() throws Exception {
        String ownerToken = registerAndGetToken("ex-owner2@example.test", "Owner Two");
        String requesterToken = registerAndGetToken("ex-req3@example.test", "Requester Three");

        long lendOnlyItemId = createItem(ownerToken, """
                {"title":"Đồ chỉ cho mượn","listingType":"LEND"}
                """);

        mockMvc.perform(post("/api/exchange-requests")
                        .header("Authorization", "Bearer " + requesterToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetItemId":%d,"offeredItemTitle":"Sách"}
                                """.formatted(lendOnlyItemId)))
                .andExpect(status().isBadRequest());

        long bothItemId = createItem(ownerToken, """
                {"title":"Bàn phím cơ","listingType":"BOTH","desiredExchangeItem":"Chuột không dây"}
                """);

        String exRes = mockMvc.perform(post("/api/exchange-requests")
                        .header("Authorization", "Bearer " + requesterToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetItemId":%d,"offeredItemTitle":"Chuột Logitech G304"}
                                """.formatted(bothItemId)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long exId = ((Integer) JsonPath.read(exRes, "$.data.id")).longValue();

        // Requester hủy đề nghị
        mockMvc.perform(patch("/api/exchange-requests/" + exId + "/cancel")
                        .header("Authorization", "Bearer " + requesterToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CANCELLED"));

        // Gửi lại và Owner từ chối
        String exRes2 = mockMvc.perform(post("/api/exchange-requests")
                        .header("Authorization", "Bearer " + requesterToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetItemId":%d,"offeredItemTitle":"Chuột Logitech MX Anywhere"}
                                """.formatted(bothItemId)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long exId2 = ((Integer) JsonPath.read(exRes2, "$.data.id")).longValue();

        mockMvc.perform(patch("/api/exchange-requests/" + exId2 + "/reject")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REJECTED"));

        // Kiểm tra danh sách incoming & mine
        mockMvc.perform(get("/api/exchange-requests/incoming")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(2));

        mockMvc.perform(get("/api/exchange-requests/mine")
                        .header("Authorization", "Bearer " + requesterToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(2));
    }

    private long createItem(String token, String json) throws Exception {
        String res = mockMvc.perform(post("/api/items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return ((Integer) JsonPath.read(res, "$.data.id")).longValue();
    }

    private String registerAndGetToken(String email, String fullName) throws Exception {
        String res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password123","fullName":"%s"}
                                """.formatted(email, fullName)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(res, "$.data.token");
    }
}
