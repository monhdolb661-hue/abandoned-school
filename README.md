# ABANDONED SCHOOL — GitHub Pages хувилбар

## iPhone-оос GitHub Pages дээр нийтлэх

1. Safari дээр https://github.com нээж нэвтэр.
2. `+` → **New repository** сонго.
3. Repository нэрийг `abandoned-school` гэж өгөөд **Public** сонго (GitHub Pages-ийн үнэгүй тохиргоонд public repo хамгийн амар).
4. **Create repository** дар.
5. **Add file** → **Upload files** руу ор.
6. Энэ ZIP-ийг эхлээд Files app дотроо задлаад, `index.html`, `game.js`, `assets` хавтас доторх 5 зургийг repository-ийн үндсэн хэсэгт байршуул. `assets` хавтсыг яг энэ нэрээр нь хадгал.
7. **Commit changes** дар.
8. Repository → **Settings** → **Pages**.
9. **Build and deployment** хэсэгт **Deploy from a branch** сонго.
10. Branch: `main`, folder: `/ (root)` сонгоод **Save** дар.
11. Хэдэн минутын дараа Pages хэсэгт гарч ирэх `https://...github.io/abandoned-school/` холбоосоор Safari дээр тогло.

## iPhone удирдлага
- Зүүн доод joystick: хөдлөх
- Дэлгэцэн дээр хуруугаа чирэх: харах
- USE: түлхүүр авах / нуугдах / машинд суух
- LIGHT: гар чийдэн асаах/унтраах
- RUN: гүйх

## Хязгаарлалт
GitHub Pages нь зөвхөн static сайт байршуулдаг; Node.js + Socket.IO сервер ажиллуулдаггүй. Энэ багцын solo mode ажиллана. 5 хүртэлх найзтай multiplayer-д тусдаа Node.js сервер байршуулж, client-ийн Socket.IO холболтыг тэр серверийн URL руу тохируулах шаардлагатай.

Three.js CDN-ээс татагддаг тул тоглоход интернет хэрэгтэй. Энэ нь эхний тоглож болох прототип; жинхэнэ AAA график, бүрэн rig/animation, мэргэжлийн voice/sound production хараахан биш.
