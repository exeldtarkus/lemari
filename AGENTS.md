# Project Manager Agents Instructions

Agents working in this repository should read the main instructions first: [Copilot Instructions](.github/copilot-instructions.md).

## Use this file for

- Finding the authoritative workflow for edits and validation.
- Keeping command, configuration, and localization changes consistent.
- Applying minimal, safe changes aligned with repository conventions.

## Typical agent tasks

- Update extension manifest contributions and related localization keys.
- Adjust source/configuration files and run repository validation commands.
- Verify build, lint, and Extension Development Host checks before finishing.

## TDD (wajib)

- Alur tiap perubahan: tulis test dulu → jalankan, pastikan **gagal** (red) → kode minimal sampai lulus (green) → refactor, test tetap lulus.
- Test ada di `src/test/suite/*.test.ts` (mocks di `src/test/suite/mocks`); jalankan dengan `npm test` (tsc + webpack + test extension host, butuh display; di headless/CI pakai `xvfb-run -a npm test`). Jangan tambah library test baru.
- Sebelum selesai jalankan juga `npm run pretest` (compile + lint) dan pastikan bersih.
- Bug: tulis test yang mereproduksi bug dulu, baru perbaiki.
- Logika yang bisa dipisah dari API `vscode` sebaiknya ditaruh di modul tersendiri supaya mudah dites; file yang menyentuh `vscode` dijaga tipis.

## Konvensi fitur / perubahan

- Perubahan perilaku wajib disertai test dan, bila menyentuh command / setting / teks UI, update `package.json`, `package.nls*.json`, dan `l10n` sesuai [Copilot Instructions](.github/copilot-instructions.md).
- Satu fitur/perbaikan = satu perubahan terfokus; jangan menggabungkan beberapa task dalam satu commit.
- Jangan ubah file hasil build (`out/`, `dist/`, `*.vsix`) secara manual.

## Penyelesaian TODO (wajib)

Daftar kerja ada di `TODO.md` di root repo (belum ada; buat bila diperlukan, judul `# TODO`, item `- [ ] <ringkasan>`). Cek `git check-ignore -v TODO.md`; bila tidak ter-ignore, jangan ikut di-commit (tambahkan ke `.git/info/exclude`).

Setiap kali satu item TODO selesai dan `npm test` lulus:

1. Tandai item itu `[x]` di `TODO.md`.
2. Tanya user (pilihan: "Commit + push", "Commit saja", "Jangan commit dulu"); jangan pernah commit atau push tanpa jawaban user (kecuali item `review:` dari prompt `*`, lihat di bawah).
3. Commit = 1 per item TODO (test + kode dalam commit yang sama), pesan ikut gaya project (`feat:` / `fix:` / `chore:`, lihat `git log --oneline`), tanpa atribusi AI apa pun (tanpa `Co-Authored-By`, tanpa kata Claude/AI).
4. Penandaan `[x]` dan pertanyaan commit hanya dilakukan di percakapan utama, bukan oleh subagent / background agent. Agent boleh mengerjakan kode & menjalankan test lalu melapor; percakapan utama yang memverifikasi `npm test`, menandai TODO, dan bertanya ke user.

## Prompt berawalan `*` (review) — langsung dikerjakan

- Di project ini, prompt berawalan `*` (mis. `*review ...`) TIDAK hanya dicatat: aturan global "catat saja" ditimpa oleh aturan ini.
- Alur: (1) catat sebagai `- [ ] review: <isi>` di `TODO.md` (buat bila belum ada); (2) langsung kerjakan dengan alur TDD di atas; (3) setelah `npm test` lulus tandai `- [x]`; (4) commit lokal (tanpa push), 1 commit per task, tanpa atribusi AI, tanpa bertanya.
- Bila isi prompt tidak jelas/acak, catat apa adanya dan tanya user sebelum mengerjakan.
- Jangan push; jangan jalankan `npm run deploy` atau `npm run package` untuk rilis.
