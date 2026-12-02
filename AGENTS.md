# AGENTS.md — Developer & Agent Guidelines

This document defines core architectural principles, behavioral rules, design guidelines, and code conventions for developers and AI agents working on **poseclub studio**.

---

## 🏛️ 1. Project Context & Brand Identity

* **Brand Name**: `poseclub studio`
* **Brand Vibe**: Timeless Monochrome, Minimalist Editorial, Luxury Fashion Photobooth.
* **Physical Location**: 1327 S Harbor Blvd, Fullerton, CA 92832, United States.
* **Official Instagram**: `@poseclub.photobooth` (https://www.instagram.com/poseclub.photobooth).
* **Reference Sources**:
  * Canva Design concept ("Flow Frame"): Cream background (`#FAF8F5`), calligraphy signature `Poseclub`, double-line pill buttons (`✦ START`, `✦ CONFIRM`), overlapping frame mockups, circular navigation buttons (`BACK ←`, `VOUCHER 🎫`).
  * `mysketchbooth.com`: 10 distinct frame themes (Stars, Hearts, Cutout, Valentine, Birthday, Brand, etc.), custom strip text, individual photo card exports, camera/upload duality, direct print formatting.

---

## 📐 2. Core Architectural Invariants

### 🚫 Non-Negotiable Rule 1: Zero-Scroll Single-Screen Layout (`h-[100dvh]`)
* Every tab and view MUST fit comfortably inside the screen height (`h-[100dvh] overflow-hidden`).
* **NEVER** introduce vertical scrollbars to the outer body or main tab containers.
* Use proportional sizing, compact paddings, and flex/grid distribution so every control stays visible at every size in the Rule 4 matrix.

### 🔒 Non-Negotiable Rule 2: 100% Client-Side Processing & Privacy
* All camera streams, image cropping, filter application, and canvas exports run strictly on the user's browser.
* **NEVER** upload user photos or faces to an external server or database.
* The application requires **zero backend infrastructure** and incurs **$0 hosting cost**.

### 🌐 Non-Negotiable Rule 3: Strict Bilingual Parity (`vi` & `en`)
* Any new UI string, label, button, or notification MUST be added to both `vi` and `en` in `src/i18n/translations.ts`.
* The application must support instant 1-click language toggling via the `[ VI | EN ]` switcher on the navigation bar.

### 📱 Non-Negotiable Rule 4: Separate Desktop and Mobile Layouts
* Design by **shape**, not just width: `sm:`/`md:`/`lg:` choose the column structure; height queries (`max-height:800px`, `700px`, `500px`) compact vertically. Landscape phone is not a small desktop.
* Verify every tab and every booth step in both `vi` and `en` at this matrix:

| Class | Sizes | Required layout |
|---|---|---|
| Phone portrait | 375×812, 390×844 | single column; footer pinned; nothing clipped |
| Short phone | 375×667 | compact title/cards; footer fully visible |
| Phone landscape | 667×375, 844×390 | `max-height:500px` layout: 48px header, frame picker in one row, secondary text hidden |
| Tablet | 768×1024, 1024×768 | `sm:`/`md:` grid; no absolutely positioned button outside viewport |
| Desktop | 1280×800, 1920×1080 | full layout; centered decoration never overlaps controls |

* Browser gate per size: `document.documentElement.scrollHeight === innerHeight`, `scrollWidth === innerWidth`, every interactive element's rect inside the viewport, and no two visible controls overlapping >25% area.
* If an element does not fit, hide or stack it — never shrink primary buttons or drop their labels to make room.

---

### 🖼️ Frame workflow skill
* Before adding, replacing or debugging custom frame PNGs, read `.claude/skills/photobooth-frames/SKILL.md`.
* It documents the checkerboard-to-alpha conversion, the draw order (photo first, frame on top), and every file that must stay in sync.

---

## 📁 3. Project Directory Map

```
src/
├── App.tsx                     # Main layout & React Router v7 routes
├── main.tsx                    # ReactDOM root wrapped with BrowserRouter
├── index.css                   # Tailwind base, typography & keyframes
├── config/
│   └── studio.ts               # Single source of truth for physical studio information
├── i18n/
│   └── translations.ts         # Type-safe bilingual dictionary (VI / EN)
├── components/
│   ├── Navigation.tsx          # Top tab navigation bar, language switcher & audio toggle
│   ├── icons/
│   │   └── InstagramIcon.tsx   # Pixel-perfect minimal Instagram SVG icon
│   ├── Photobooth/
│   │   ├── types.ts            # Core types (FilterType, LayoutType, FrameTheme, etc.)
│   │   ├── FrameThemes.ts      # 10 Frame themes configuration and metadata
│   │   ├── FrameMockup.tsx     # Overlapping photostrip mockups for Step 1
│   │   ├── ThemedFramePreview.tsx # Centered preview with < > carousel for Step 2
│   │   ├── SoundEffects.ts     # Web Audio API shutter click and countdown beeps
│   │   ├── BoothContext.tsx    # Shared booth state + camera lifecycle across step routes
│   │   ├── steps/              # FrameSelect / ThemeSelect / Capture / Confirm pages
│   │   └── CanvasExporter.ts   # 300 DPI high-res canvas renderer & print helper
│   └── tabs/
│       ├── HomeTab.tsx         # Route / & /home (Canva Slide 1 replica)
│       ├── BoothTab.tsx        # Route /photobooth/* (provider + nested step outlet)
│       ├── StudioTab.tsx       # Route /studio (Fullerton showroom & Google Maps)
│       └── GuideTab.tsx        # Route /how-to-use & /guide (3-step user guide)
```

---

## 🎨 4. Design & Styling System

* **Color Palette**:
  * Background: `#FAF8F5` (Warm Cream Ivory)
  * Dark Accent: `#0C0C0C` / `#111111` (Deep Noir)
  * Hairline Borders: `border-black/10`, `border-black/20`, `border-[#C5A880]/50` (Champagne Gold)
  * Pastel Photo Slots: `#FDEEC8` (Soft Butter Yellow)
  * Green Photo Slot (chroma key): `#00B140` — solid green slot in `exported-frames/style-1-polaroid-green` frames; becomes transparent via `.claude/skills/photobooth-frames/scripts/green_to_alpha.py` → `exported-frames/style-1-polaroid-green-alpha`. Frame 4 uses `(0,191,99)`; auto-detected by the same script.
  * Alternative chroma key: `#05FF00` — bright green marker (`RGB 5, 255, 0`).
* **Typography Scale**:
  * Script / Calligraphy: `font-script` (`"Alex Brush"`, `"Pinyon Script"`, cursive) — used for brand name `Poseclub` and signature marks.
  * Luxury Serif: `font-serif` (`"Playfair Display"`) & `font-editorial` (`"Cormorant Garamond"`) — used for headlines and titles.
  * Modern Sans: `font-sans` (`"Inter"`) — used for body copy and descriptions.
  * Monospace: `font-mono` — used for buttons, metadata, and timestamps.
* **Component Patterns**:
  * Buttons: Pill-shaped (`rounded-full`), double border or bold border, uppercase tracking.
  * Circular controls: `w-11 h-11` or `w-14 h-14` rounded-full buttons for `BACK ←`, `VOUCHER 🎫`, and `< >` carousel arrows.

---

## 📸 5. Photobooth Engine Specifications

1. **Camera Stream**:
   * Request constraints: `video: { width: { ideal: 1920 }, height: { ideal: 1440 }, facingMode: 'user' }`.
   * **Do not request audio/microphone permissions** (camera only) to minimize browser permission friction.
   * Mirror Mode: Mặc định bật `transform: scaleX(-1)` để người chụp selfie tự nhiên.
2. **Step 3 (Take Photos) Two-Column View**:
   * **Left Column**: Live Photostrip Progress Preview displaying the exact chosen style and theme. When a shot is taken, the photo immediately appears in the corresponding slot with the active filter.
   * **Right Column**: Live video viewfinder with countdown overlay, white flash animation (220ms), and shutter sound.
3. **Canvas 300 DPI Export**:
   * Tất cả 72 khung đã đăng ký đều có overlay PNG; ảnh xuất dùng đúng kích thước pixel của PNG nguồn: style 1/2/3/5/6 xuất ở 1240 x 1844 px; app style 4 (6 ảnh ngang, thư mục nguồn `style-5-grid-2x3/`) xuất ở 1844 x 1240 px. Bảng đổi số legacy nằm ở `FrameThemes.ts` (`LEGACY_STYLE_TO_APP_STYLE`).
   * Card ảnh đơn lẻ: 1200 x 1500 px. Mọi PNG xuất đều mang chunk pHYs 300 DPI (`pngDpi.ts`); khổ giấy do hộp thoại in chọn.
   * In ấn qua `@media print { @page { size: auto; margin: 0; } }`.

---

## ✍️ 6. Git Commit & Attribution Policy (Mandatory)

* **Sole Attributed Author**: The user must be the sole attributed author on all commits.
* **Prohibited Trailers**:
  * **NEVER** add `Co-Authored-By:` trailers to commit messages.
  * **NEVER** add AI signatures, notices, or badges (e.g. `🤖 Generated with Claude Code`, `Generated by Claude`, etc.).
* **Commit Conventions**: Use Conventional Commits with concise, lowercase descriptions:
  * `feat: ...` for new features
  * `fix: ...` for bug fixes
  * `refactor: ...` for code refactoring
  * `style: ...` for visual styling adjustments
  * `docs: ...` for documentation updates
