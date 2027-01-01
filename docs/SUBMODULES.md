# Git Submodules Hướng Dẫn

Dự án này sử dụng Git Submodules để liên kết với repo `brand` chứa bộ nhận diện thương hiệu (logo, icon, color guide).

## Cấu trúc

```
uit-workspace/
├── assets/
│   └── brand/  ← Submodule liên kết đến https://github.com/Re-UIT/brand
│       ├── app-icons/
│       ├── logos/
│       ├── banners/
│       ├── third-party/
│       └── README.md
└── docs/
```

## Clone dự án

### Lần đầu tiên (với submodule)

```bash
git clone --recursive https://github.com/Re-UIT/uit-workspace
cd uit-workspace
```

Flag `--recursive` sẽ tự động clone tất cả submodules.

### Nếu đã clone trước đó (mà chưa có submodule)

```bash
cd uit-workspace
git submodule update --init --recursive
```

## Cập nhật brand assets

Khi muốn lấy phiên bản mới nhất từ `brand` repo:

```bash
cd assets/brand
git pull origin main
cd ../..
git add assets/brand
git commit -m "chore: update brand assets"
git push
```

Hoặc cách nhanh hơn:

```bash
git submodule update --remote assets/brand
git add assets/brand
git commit -m "chore: update brand assets"
git push
```

## Công việc hàng ngày

### Thay đổi code app (không liên quan submodule)

```bash
git add src/
git commit -m "feat: add new feature"
git push
```

### Thay đổi brand assets

**Không edit trực tiếp trong `assets/brand`!** 

Nếu cần thay đổi brand:
1. Clone/edit `brand` repo riêng: https://github.com/Re-UIT/brand
2. Commit và push lên `brand` repo
3. Quay lại `uit-workspace`, update submodule (xem mục "Cập nhật brand assets")

## Troubleshooting

### Submodule không được clone

```bash
git submodule update --init --recursive
```

### Thay đổi trong submodule bị mất

Submodule luôn sync với `brand` repo. Nếu edit trực tiếp trong `assets/brand`:

```bash
cd assets/brand
git status  # Xem thay đổi
git checkout .  # Hoàn tác thay đổi
```

### Commit submodule từ người khác nhưng chưa có locally

```bash
git submodule update --init --recursive
```

## Các lệnh hữu ích

| Lệnh | Mô tả |
|------|-------|
| `git submodule update --init --recursive` | Init tất cả submodules |
| `git submodule update --remote` | Update tất cả submodules tới commit mới nhất |
| `git config status.submodulesummary 1` | Hiển thị submodule changes trong `git status` |
| `git clone --recursive <url>` | Clone repo kèm tất cả submodules |

## Tham khảo

- [Git Submodules Documentation](https://git-scm.com/book/en/v2/Git-Tools-Submodules)
- [Re:UIT Brand Repo](https://github.com/Re-UIT/brand)
