const { encode } = require('./encode.js');
const axios = require('axios');

console.log("=== TEST CHỈ VỚI X-GNARLY (KHÔNG CẦN X-BOGUS) ===\n");

const testData = {
    queryString: "locale=en&language=en&oec_seller_id=7496300595204425991&aid=4068&app_name=i18n_ecom_shop&fp=verify_mf3n4g0f_TFPwCCUD_2Tiw_4gJL_8hIB_qmur8jy3hZFt&device_platform=web&cookie_enabled=true&screen_width=1536&screen_height=864&browser_language=en-US&browser_platform=Win32&browser_name=Mozilla&browser_version=5.0%20%28Windows%20NT%2010.0%3B%20Win64%3B%20x64%29%20AppleWebKit%2F537.36%20%28KHTML%2C%20like%20Gecko%29%20Chrome%2F126.0.0.0%20Safari%2F537.36&browser_online=true&timezone_name=America%2FLos_Angeles&msToken=bdfmFJE2rxR8cJiSHcSJNku1JNy-CzK0I5TnH9mvryWvcJgO2wMrfPQ7paPePONkzqzYmyhfmcXiacx_g90Oi4XX1QJFdpAhrMfSVXv6fXs1xQ-BVyJWbvBwXdAhgTQTwdONP6VO35A=",
    body: JSON.stringify({
        "promotion_name": "Test Only X-Gnarly 123  kkk",
        "period": { 
            "start_time": "1756903800", 
            "end_time": "1757076600" 
        },
        "display_channels": [1],
        "type_detail": 9,
        "flash_sale_products": [],
        "promotion_limit_dimension": 4,
        "check_strikethrough_price": true
    }),
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
};

async function testOnlyXGnarly() {
    try {
        console.log("1. Tạo X-Gnarly...");
        const xGnarly = encode(testData);
        console.log("✓ X-Gnarly:", xGnarly);
        console.log();

        console.log("2. Chuẩn bị request CHỈ với X-Gnarly...");
        
        const baseUrl = 'https://seller-us.tiktok.com/api/v1/promotion/flash_sale/create';
        const urlWithGnarly = `${baseUrl}?${testData.queryString}&X-Gnarly=${xGnarly}`;
        
        const requestBody = JSON.parse(testData.body);
        const headers = {
            'User-Agent': testData.userAgent,
            'Content-Type': 'application/json',
            'Accept': '*/*',
            'Origin': 'https://seller-us.tiktok.com',
            'Referer': 'https://seller-us.tiktok.com/promotion/marketing-tools/regular-flash-sale/create?back=1',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept-Encoding': 'gzip, deflate, br, zstd',
            'Connection': 'keep-alive',
            'Sec-Fetch-Dest': 'empty',
            'Sec-Fetch-Mode': 'cors',
            'Sec-Fetch-Site': 'same-origin',
            'Sec-Ch-Ua': '"Not/A)Brand";v="8", "Chromium";v="126"',
            'Sec-Ch-Ua-Mobile': '?0',
            'Sec-Ch-Ua-Platform': '"Windows"',
            'Priority': 'u=1, i',
            'Cookie': 'test_flag=0; goofy_grayscale_uid=9832a9dcbe4e593eee3e44ddf04e6b1b; ssid_ucp_v1_tiktokseller=1.0.0-KDFiOTg2ZWQxY2NhOTE1ZjA2N2I3Njk5OTQ1ODY0NWE2Mjc1NTc1NWUKGgiUiJau96Dgw2gQuNXfxQYY5B84AUDrB0gEEAQaB3VzZWFzdDUiIDAyNzAyMGY0YzMyZDFiYTMzMjZlYTViZWU2Nzk1OGU1; passport_fe_beating_status=true; global_seller_id_unified_seller_env=7496300595204425991; app_id_unified_seller_env=4068; sid_guard_tiktokseller=027020f4c32d1ba3326ea5bee67958e5%7C1756883640%7C259193%7CSat%2C+06-Sep-2025+07%3A13%3A53+GMT; gs_seller_type_for_report=pop; _ga_BZBQ2QHQSP=GS2.1.s1756883585$o1$g1$t1756883637$j8$l0$h1001908209; msToken=aUFBpEU87a9q6HYFz36uc3hSICEGg8sY7CklrsaHECPrRg1_BhLZIpVjlQLkKb28UDkC836jIsZU7eF9pcousUeKgpCxrn-HE2vIYignpajGXEkiS_Dq8Foii5YnIE99LXC8bDAeZw==; SELLER_TOKEN=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOjc1MzIxMzA3NzA4NDEwNzY3NTYsIk9lY1VpZCI6NzQ5NjMwMDU5NTIwNDQyNTk5MSwiT2VjU2hvcElkIjo3NDk2MzAwNTk1MjA0NDI1OTkxLCJTaG9wUmVnaW9uIjoiIiwiR2xvYmFsU2VsbGVySWQiOjc0OTYzMDA1OTUyMDQ0MjU5OTEsIlNlbGxlcklkIjo3NDk2MzAwNTk1MjA0NDI1OTkxLCJleHAiOjE3NTY5NzAwNTgsIm5iZiI6MTc1Njg4MjY1OH0.9htDv03IQjNJBNa3C-8BEmEybRVz1WUqwIUCbMyWyn8; sessionid_ss_tiktokseller=027020f4c32d1ba3326ea5bee67958e5; sessionid_tiktokseller=027020f4c32d1ba3326ea5bee67958e5; uid_tt_ss_tiktokseller=c8f29c2cf0951090c0d9b00f578b549760d266254af9445b14d14b1ebd3200d1; passport_csrf_token=36d836ee711ec85fb2ae4c615cb9f802; ssid_ucp_sso_v1_ads=1.0.0-KGE1NTRkYjhlY2ZmOWI1ZGQ5Njc5ZWMwYzg2NGJlNTczZGUyNjFlMmUKGgiUiJau96Dgw2gQstXfxQYY5B84AUDrB0gGEAMaA215MiIgMTMyMjVjYmM4ZGQ5NTc1Y2U0NDFhYjVkNDI5NzgxYzg; sid_ucp_sso_v1_ads=1.0.0-KGE1NTRkYjhlY2ZmOWI1ZGQ5Njc5ZWMwYzg2NGJlNTczZGUyNjFlMmUKGgiUiJau96Dgw2gQstXfxQYY5B84AUDrB0gGEAMaA215MiIgMTMyMjVjYmM4ZGQ5NTc1Y2U0NDFhYjVkNDI5NzgxYzg; sso_uid_tt_ads=68c715ba9c42d61a1bca4f2da555577704b4f14d7fbc72d0231704c4ec710782; ttcsid=1756883589809::3wj-bbAskTL2Zm_8uREr.1.1756883589809; sid_ucp_v1_tiktokseller=1.0.0-KDFiOTg2ZWQxY2NhOTE1ZjA2N2I3Njk5OTQ1ODY0NWE2Mjc1NTc1NWUKGgiUiJau96Dgw2gQuNXfxQYY5B84AUDrB0gEEAQaB3VzZWFzdDUiIDAyNzAyMGY0YzMyZDFiYTMzMjZlYTViZWU2Nzk1OGU1; uid_tt_tiktokseller=c8f29c2cf0951090c0d9b00f578b549760d266254af9445b14d14b1ebd3200d1; d_ticket_ads=97ee2d408bbc93494ecdde600dc151a60a9a3; _tt_enable_cookie=1; _ttp=32BARkqc8OuZVfeKW9K4fYIgFK5.tt.1; FPID=FPID2.2.mIsuxzODvx6AnBVrwhNAP9qbtlXilD5rwqE28ckRiN4%3D.1756883585; _fbp=fb.1.1756883586685.1314974346; _gtmeec=e30%3D; FPAU=1.2.173180504.1756883587; sso_user_ads=13225cbc8dd9575ce441ab5d429781c8; ttcsid_CMSS13RC77U1PJEFQUB0=1756883589809::F-HGC7SL7gNkFA3GL-dX.1.1756883590646; s_v_web_id=verify_mf3n4g0f_TFPwCCUD_2Tiw_4gJL_8hIB_qmur8jy3hZFt; sso_user_ss_ads=13225cbc8dd9575ce441ab5d429781c8; i18next=en; sid_tt_tiktokseller=027020f4c32d1ba3326ea5bee67958e5; FPLC=eN5ZbwheXxh2BjKuZK%2FkFHzM%2FsEtT5tYJtCh9oSiITq1s4P2OuRwALtDaUal0WzR0fxzd4JP6KNiq%2F34LjdfUAIx6JtfoWxe6XF91tPONAonRE%2FA4woZPi%2FhkfZMTA%3D%3D; passport_csrf_token_default=36d836ee711ec85fb2ae4c615cb9f802; sso_uid_tt_ss_ads=68c715ba9c42d61a1bca4f2da555577704b4f14d7fbc72d0231704c4ec710782; _ga=GA1.1.1592299551.1756883585; tt_ticket_guard_client_web_domain=2; SHOP_ID=7532235452238432014; d_ticket_tiktokseller=9354fb2dcadf0877f2318183ccbf2c1a0a9a3; _m4b_theme_=new; ttwid=1%7CqlmOnfyFagEmxsWjZRsdxWVtqxoYx0eWFTNEOIyUQzk%7C1756915725%7Cc9ca79beb801fd0e0ae5dd5892dec97c58c2b82fd98fe279f2b79753e268650f; tt_ticket_guard_client_data=eyJ0dC10aWNrZXQtZ3VhcmQtdmVyc2lvbiI6MiwidHQtdGlja2V0LWd1YXJkLWl0ZXJhdGlvbi12ZXJzaW9uIjoxLCJ0dC10aWNrZXQtZ3VhcmQtcHVibGljLWtleSI6IkJCZHlSNVdjVFAzcGl0bHlPem5LWitjaFlDc1EzR2pDUWpVWEdNc3Arb0JPakJTV2xsT0R3VEZnbUJ0WHpxU3dHT1dtazNMaFM2M2xIOWpndEhVWkFGOD0iLCJ0dC10aWNrZXQtZ3VhcmQtd2ViLXZlcnNpb24iOjF9; gd_random=eyJwZXJjZW50IjowLjk0Nzc5NDc5NzQ3NzY2NTgsIm1hdGNoIjp0cnVlfQ==.RnaxqNsAPdcD2SyOWRAkjz4UFnsLHPUBXZwjsr0dduY=; msToken=bdfmFJE2rxR8cJiSHcSJNku1JNy-CzK0I5TnH9mvryWvcJgO2wMrfPQ7paPePONkzqzYmyhfmcXiacx_g90Oi4XX1QJFdpAhrMfSVXv6fXs1xQ-BVyJWbvBwXdAhgTQTwdONP6VO35A=; user_oec_info=0a5376e0df3d59730b759116f5afd8c49d3cafe9e843a75eef98a05a6f82da2024e4b4b3307db293911600eecba12626883e1409ecf61b5ab7d8b96b25f68da6d9be181c408678d2ef0ee8aa0bdfcc51ff70e149e71a490a3c000000000000000000004f6e3a21adeb3ce2b9ad1a465d5996baaadb5f8b59542a4420f31e31771a59986a9ce71ad4d2889b6b23f2266a10c741f589108f9cfb0d1886d2f6f20d220104d7d1d41b'
        };

        console.log("✓ URL:", urlWithGnarly);
        console.log("✓ Body:", JSON.stringify(requestBody, null, 2));
        console.log();

        console.log("3. Gửi request đến TikTok API...");
        console.log("⚠️  LƯU Ý: Đây là request thực tế CHỈ với X-Gnarly!");
        console.log();

        const response = await axios.post(urlWithGnarly, requestBody, { 
            headers: headers,
            timeout: 30000
        });
        
        console.log("✅ REQUEST THÀNH CÔNG!");
        console.log("Status Code:", response.status);
        console.log("Content-Length:", response.headers['content-length']);
        console.log("Response Data:", JSON.stringify(response.data, null, 2));
        console.log();

        if (response.data && response.data.code === 0) {
            if (response.data.data) {
                console.log("🎉 PROMOTION ĐÃ ĐƯỢC TẠO THÀNH CÔNG TRÊN TIKTOK!");
                console.log("Promotion Data:", JSON.stringify(response.data.data, null, 2));
            } else {
                console.log("⚠️  Response thành công nhưng không có data object");
                console.log("Content-Length:", response.headers['content-length']);
                console.log("Có thể response có data nhưng không phải JSON object");
            }
        } else {
            console.log("⚠️  Request thành công nhưng có lỗi trong response");
            console.log("Code:", response.data?.code);
            console.log("Message:", response.data?.message);
        }

    } catch (error) {
        console.error("❌ LỖI KHI GỬI REQUEST:");
        
        if (error.response) {
            console.error("Status Code:", error.response.status);
            console.error("Response Data:", JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Lỗi:', error.message);
        }
    }
}

// Chạy test
testOnlyXGnarly();
