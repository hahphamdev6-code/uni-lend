package com.unilend.backend.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Dịch vụ tải ảnh lên Cloud Object Storage (Cloudinary CDN).
 * Nếu chưa cấu hình thông tin Cloudinary trong .env, hệ thống tự động trả về empty
 * để UserService / ItemService lưu vào thư mục tĩnh /uploads/** như mặc định.
 */
@Slf4j
@Service
public class CloudStorageService {

    private static final Pattern SECURE_URL_PATTERN =
            Pattern.compile("\"secure_url\"\\s*:\\s*\"([^\"]+)\"");

    @Value("${app.cloudinary.cloud-name:}")
    private String cloudName;

    @Value("${app.cloudinary.api-key:}")
    private String apiKey;

    @Value("${app.cloudinary.api-secret:}")
    private String apiSecret;

    private volatile HttpClient httpClient;

    private HttpClient getHttpClient() {
        HttpClient client = this.httpClient;
        if (client == null) {
            synchronized (this) {
                client = this.httpClient;
                if (client == null) {
                    client = HttpClient.newBuilder()
                            .connectTimeout(Duration.ofSeconds(10))
                            .build();
                    this.httpClient = client;
                }
            }
        }
        return client;
    }

    public boolean isCloudConfigured() {
        return cloudName != null && !cloudName.isBlank()
                && apiKey != null && !apiKey.isBlank()
                && apiSecret != null && !apiSecret.isBlank();
    }

    /**
     * Tải ảnh đã qua kiểm định lên Cloudinary và trả về đường dẫn HTTPS CDN.
     * Trả về null nếu chưa cấu hình Cloudinary hoặc khi kết nối mạng lỗi.
     */
    public String uploadImageIfConfigured(ImageUploadValidator.ValidatedImage image, String folder) {
        if (!isCloudConfigured()) {
            return null;
        }
        try {
            long timestamp = System.currentTimeMillis() / 1000L;
            String toSign = "folder=" + folder + "&timestamp=" + timestamp + apiSecret.trim();
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            String signature = HexFormat.of().formatHex(md.digest(toSign.getBytes(StandardCharsets.UTF_8)));

            String mime = ".jpg".equalsIgnoreCase(image.extension()) ? "image/jpeg" : "image/png";
            String dataUri = "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(image.bytes());

            String formBody = "file=" + URLEncoder.encode(dataUri, StandardCharsets.UTF_8)
                    + "&api_key=" + URLEncoder.encode(apiKey.trim(), StandardCharsets.UTF_8)
                    + "&timestamp=" + timestamp
                    + "&folder=" + URLEncoder.encode(folder, StandardCharsets.UTF_8)
                    + "&signature=" + signature;

            URI endpoint = URI.create("https://api.cloudinary.com/v1_1/" + cloudName.trim() + "/image/upload");
            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .timeout(Duration.ofSeconds(20))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(formBody))
                    .build();

            HttpResponse<String> response = getHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                Matcher matcher = SECURE_URL_PATTERN.matcher(response.body());
                if (matcher.find()) {
                    return matcher.group(1).replace("\\/", "/");
                }
            } else {
                log.warn("Cloudinary trả về mã lỗi {}: {}", response.statusCode(), response.body());
            }
        } catch (Exception e) {
            log.warn("Không thể tải ảnh lên Cloudinary, chuyển sang lưu trữ cục bộ: {}", e.getMessage());
        }
        return null;
    }
}
