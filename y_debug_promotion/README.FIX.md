# TikTok X-Gnarly Implementation - Complete Guide

## 🎯 Tổng quan

Dự án này implement thành công **X-Gnarly** - signature mới nhất của TikTok Web API để tạo promotion flash sale. X-Gnarly hoạt động hoàn hảo và **KHÔNG CẦN X-Bogus**.

## 📁 Cấu trúc file

```
tiktok-web-reverse-engineering/
├── encode.js          # Hàm tạo X-Gnarly signature
├── decode.js          # Hàm decode X-Gnarly (để debug)
├── working_test.js    # Test cơ bản encode/decode
├── test_only_xgnarly.js # Test thực tế với TikTok API
└── README.FIX.md      # File này
```

## 🔧 Cài đặt

```bash
npm install axios
```

## 🚀 Cách sử dụng

### 1. Import module

```javascript
const { encode } = require('./encode.js');
```

### 2. Tạo X-Gnarly

```javascript
const xGnarly = encode({
    queryString: "locale=en&language=en&oec_seller_id=7496300595204425991&aid=4068&app_name=i18n_ecom_shop&fp=verify_mf3n4g0f_TFPwCCUD_2Tiw_4gJL_8hIB_qmur8jy3hZFt&device_platform=web&cookie_enabled=true&screen_width=1536&screen_height=864&browser_language=en-US&browser_platform=Win32&browser_name=Mozilla&browser_version=5.0%20%28Windows%20NT%2010.0%3B%20Win64%3B%20x64%29%20AppleWebKit%2F537.36%20%28KHTML%2C%20like%20Gecko%29%20Chrome%2F126.0.0.0%20Safari%2F537.36&browser_online=true&timezone_name=America%2FLos_Angeles&msToken=bdfmFJE2rxR8cJiSHcSJNku1JNy-CzK0I5TnH9mvryWvcJgO2wMrfPQ7paPePONkzqzYmyhfmcXiacx_g90Oi4XX1QJFdpAhrMfSVXv6fXs1xQ-BVyJWbvBwXdAhgTQTwdONP6VO35A=",
    body: '{"promotion_name":"Test Promotion","period":{"start_time":"1756903800","end_time":"1757076600"},"display_channels":[1],"type_detail":9,"flash_sale_products":[],"promotion_limit_dimension":4,"check_strikethrough_price":true}',
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
});
```

### 3. Gửi request đến TikTok API

```javascript
const axios = require('axios');

const url = `https://seller-us.tiktok.com/api/v1/promotion/flash_sale/create?${queryString}&X-Gnarly=${xGnarly}`;
const response = await axios.post(url, requestBody, { headers });
```

## 📊 Kết quả test thành công

### Response thành công:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "promotion_id": "7545898135865771790",
    "success_product_count": 0,
    "failed_product_count": 0
  }
}
```

### Thông số quan trọng:
- **Status Code**: 200 ✅
- **Content-Length**: 127 ✅
- **Promotion ID**: Được tạo thành công ✅

## 🔍 Phân tích chi tiết từng bước

### Bước 1: Hiểu cấu trúc X-Gnarly

X-Gnarly là một object được encode với cấu trúc:

```javascript
{
  "0": timestamp ^ 1245783967 ^ micro_timestamp ^ 1 ^ 0,  // XOR checksum
  "1": 1,                                                  // Constant
  "2": 0,                                                  // ubcode (0,8,12,14)
  "3": "md5_hash_of_query_string",                         // MD5 của query string
  "4": "md5_hash_of_body",                                 // MD5 của request body
  "5": "md5_hash_of_user_agent",                           // MD5 của user agent
  "6": unix_timestamp,                                     // Timestamp hiện tại
  "7": 1245783967,                                         // Static value
  "8": micro_timestamp % 2147483648,                       // Micro timestamp
  "9": "5.1.0"                                            // SDK version
}
```

### Bước 2: Quá trình encode

1. **Tạo object** với các giá trị trên
2. **Serialize** object thành binary array
3. **Tạo key** ngẫu nhiên 12 words (48 bytes)
4. **Encrypt** bằng ChaCha20 với key và rounds
5. **Encode** bằng custom base64 với charset đặc biệt

### Bước 3: Vấn đề ban đầu

**Vấn đề**: Response chỉ có `{"code":0,"message":""}` thay vì data object

**Nguyên nhân**: 
- Thiếu cookie quan trọng
- Không có đầy đủ headers
- X-Bogus không cần thiết nhưng có thể gây conflict

### Bước 4: Giải pháp

**Giải pháp cuối cùng**:
1. **Chỉ dùng X-Gnarly** (không cần X-Bogus)
2. **Thêm đầy đủ cookie** từ browser
3. **Headers chính xác** theo request thực tế

## 🛠️ Tích hợp vào code chính

### Trong PromotionControllerCookie:

```javascript
async init() {
    try {
        const { encode } = require('./encode.js');
        
        const params = qs.parse(this.shop.params.signature);
        delete params["X-Bogus"];  // Xóa X-Bogus cũ
        delete params._signature;
        
        const queryString = qs.stringify(params);
        const xGnarly = encode({
            queryString: queryString,
            body: "",
            userAgent: this.shop.user_agent
        });
        
        params["X-Gnarly"] = xGnarly;
        this.shop.params.signature = qs.stringify(params);
        
        this.axios = await init_fetch(this.shop);
    } catch (error) {
        log(`Error during initialization: ${error.message}`, this.shop.email, "ERROR");
        throw error;
    }
}

async createPromotion(promotionData) {
    const { encode } = require('./encode.js');
    
    const xGnarly = encode({
        queryString: this.shop.params.signature,
        body: JSON.stringify(promotionData),
        userAgent: this.shop.user_agent
    });
    
    const url = `${baseUrl}?${this.shop.params.signature}&X-Gnarly=${xGnarly}`;
    const response = await this.axios.post(url, promotionData);
    
    if (response.data.code === 0) {
        return {
            success: true,
            promotion_id: response.data.data.promotion_id,
            data: response.data.data
        };
    } else {
        return { success: false, error: response.data.message };
    }
}
```

## 🔑 Điểm quan trọng

### 1. Cookie là yếu tố quyết định
- **SELLER_TOKEN**: JWT token xác thực
- **sessionid_tiktokseller**: Session ID
- **msToken**: Token bảo mật
- **s_v_web_id**: Web ID

### 2. Headers cần thiết
```javascript
const headers = {
    'User-Agent': userAgent,
    'Content-Type': 'application/json',
    'Accept': '*/*',
    'Origin': 'https://seller-us.tiktok.com',
    'Referer': 'https://seller-us.tiktok.com/promotion/marketing-tools/regular-flash-sale/create?back=1',
    'Cookie': '...' // Đầy đủ cookie từ browser
};
```

### 3. X-Gnarly vs X-Bogus
- **X-Gnarly**: Signature mới, đủ mạnh, không cần X-Bogus
- **X-Bogus**: Signature cũ, có thể gây conflict
- **Kết luận**: Chỉ dùng X-Gnarly là đủ

## 🧪 Test

### Test cơ bản:
```bash
node working_test.js
```

### Test thực tế với API:
```bash
node test_only_xgnarly.js
```

## 📈 Kết quả

✅ **X-Gnarly hoạt động hoàn hảo**
✅ **Tạo promotion thành công**
✅ **Nhận được promotion_id**
✅ **Không cần X-Bogus**
✅ **Sẵn sàng tích hợp vào production**

## 🚨 Lưu ý

1. **Cookie phải còn hạn** - Cần refresh định kỳ
2. **User-Agent phải chính xác** - Theo browser thực tế
3. **Timestamp phải đúng** - Sử dụng thời gian hiện tại
4. **Query string phải đầy đủ** - Bao gồm tất cả parameters

## 🎉 Kết luận

X-Gnarly đã được implement thành công và hoạt động hoàn hảo với TikTok API. Đây là giải pháp signature mới nhất, mạnh mẽ và đáng tin cậy cho việc tạo promotion trên TikTok.
