# Đảo Sống Còn

Game sinh tồn nhiều người chơi chạy trên trình duyệt. Người chơi cùng chia sẻ một chiếc bè, kéo vật liệu từ biển, chế tạo công trình và giữ sức khỏe bằng cách ăn uống.

## Chạy game

Cần Node.js 20 trở lên.

```sh
npm start
```

Mở [http://localhost:3000](http://localhost:3000). Để chơi cùng người khác qua Internet, triển khai ứng dụng trên một máy chủ Node.js có kết nối mạng công khai; máy chủ đọc cổng từ biến môi trường `PORT`.

## Triển khai lên Render

Blueprint [`render.yaml`](./render.yaml) tạo máy chủ Node.js tại Singapore trên gói Free và gắn domain `nexarobot.cloud`.

1. Đẩy dự án lên GitHub.
2. Trong [Render Dashboard](https://dashboard.render.com), chọn **New → Blueprint**, kết nối repository và xác nhận blueprint.
3. Chờ dịch vụ triển khai xong. Render sẽ cấp một domain `*.onrender.com` và thêm `nexarobot.cloud` vào dịch vụ.
4. Nếu dùng Cloudflare, đặt **SSL/TLS encryption mode** thành **Full**. Xóa các bản ghi `A`/`AAAA` cũ cho `@` đang trỏ tới GitHub Pages, rồi tạo bản ghi `CNAME` `@` → domain `*.onrender.com` của dịch vụ với proxy **DNS only**. Tạo thêm bản ghi `CNAME` `www` trỏ cùng địa chỉ. Không xóa các bản ghi email `MX` hoặc các bản ghi `TXT` khác.
5. Nhấn **Verify** trong Render. Sau khi Render xác nhận domain và cấp HTTPS, có thể bật lại proxy Cloudflare nếu muốn. Nếu dùng nhà cung cấp DNS khác, làm theo hướng dẫn tương ứng trong phần **Custom Domains** của Render.

Gói Free có thể tạm ngừng dịch vụ khi không có hoạt động, nên lần truy cập đầu tiên sau thời gian nhàn rỗi có thể cần chờ máy chủ khởi động. Trạng thái phòng và tiến trình chơi được lưu trong bộ nhớ của máy chủ và sẽ được đặt lại khi dịch vụ khởi động lại.

## Điều khiển

- **Nhấp vào vị trí trên bè:** nhân vật tự di chuyển đến đó.
- **Q** hoặc nút **Thu thập**: kéo vật liệu trôi gần nhất trong tầm móc.
- **E** hoặc nút **Ăn dừa**: ăn dừa để hồi no.
- **R** hoặc nút **Uống nước**: uống nước cá nhân hoặc nước dự trữ trên bè.
- **Chế tạo:** dùng gỗ, lá cọ và kim loại để dựng máy lọc nước hoặc thả lưới hứng.
- **Nhân vật / Nhiệm vụ** trên thanh trên cùng: mở hoặc ẩn bảng trạng thái, túi đồ và chế tạo.
- Nguyên liệu xuất hiện ngẫu nhiên trên biển; sóng, vật phẩm và chuyển động nhân vật được làm mượt theo thời gian.

Máy chủ đồng bộ người chơi và tài nguyên trong phòng bằng sự kiện thời gian thực; tối đa 24 người chơi mỗi phòng.
