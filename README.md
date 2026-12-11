# Retro teknik arşiv

Astro ile üretilen statik bir kişisel arşiv ve yalnızca yerel bilgisayarda çalışan bir Git CMS. Yayındaki yazılar ve görseller düz dosyalardır. CMS isteğe bağlıdır. Sitedeki beş yazı, Markdown özelliklerini göstermek için hazırlanmış örneklerdir.

## Yerel geliştirme

Git ve Node.js 24 LTS kullanın. Projenin NVM sürümü `.nvmrc` içinde sabitlenir. NVM kullanıyorsanız proje dizininde `nvm install` veya sürüm yüklüyse `nvm use` çalıştırın. Proje güncel Astro sürümüyle uyumlu Node 22.23.4 ve üzeri 22.x sürümlerini de kabul eder.

```sh
npm install
npm run dev       # Astro geliştirme sunucusu, genellikle 127.0.0.1:4321
npm run admin     # Fastify ve derlenmiş CMS, 127.0.0.1:4322
npm run check     # İçerik doğrulaması ve iki uygulamada katı tip kontrolü
npm test         # İzole depo, statik çıktı ve CMS testleri
npm run build     # apps/site/dist ve Pagefind indeksi
npm run preview   # Statik çıktıyı ve tam metin aramasını incele
```

Yarn Classic (1.22.x) kullanıyorsanız bağımlılıkları proje kökünde `yarn install --frozen-lockfile` ile kurun. Statik site için `yarn build` ve `yarn preview`, geliştirme için `yarn dev`, CMS için `yarn admin` çalıştırın. Bir çalışma kopyasında bağımlılıkları aynı paket yöneticisiyle kurup güncelleyin.

Site ve CMS ayrı terminallerde birlikte çalışabilir. Tam metin araması için önce siteyi derleyin. CMS için alternatif portu `ADMIN_PORT=4323 npm run admin` ile seçebilirsiniz. Tarayıcıda terminalin verdiği `127.0.0.1` adresini kullanın.

## Yapı

| Konum | İçerik |
| --- | --- |
| `apps/site` | Astro Content Collections, Shiki, statik rotalar ve Pagefind |
| `apps/admin` | Fastify API, React, Vite ve CodeMirror |
| `content/posts` | Her yazı için bir Markdown dosyası |
| `assets/posts/<slug>/` | Yazıya ait yerel resimler |
| `shared` | İçerik şeması, Markdown görsel işleme ve ortak stil |
| `.local-drafts` | Git dışında tutulan taslaklar, özel görseller ve yerel düzenleme bilgisi |
| `site.config.ts` | Kimlik, navigasyon bağlantıları, About/Now metni ve dağıtım ayarları |
| `.github/workflows/deploy.yml` | Doğrulama, derleme ve GitHub Pages dağıtımı |

Yayın çıktısı için yalnızca `apps/site/dist` gerekir. Astro rotaları ve içerik kapıları admin paketine başvurmaz. Yalnızca siteyi kurmak için `npm ci --workspace=@archive/site --include-workspace-root` kullanabilirsiniz. Admin çalışma alanını tamamen kaldırırsanız kök `workspaces` listesini ve kilit dosyasını da güncelleyin. CMS'ye özgü testler admin paketiyle birlikte kaldırılabilir.

## Yazı yazma

Dosya adını `content/posts/<slug>.md` olarak belirleyin. Bir yazı yayınlandıktan sonra adresini korumak için slug ve dosya adını sabit tutun.

```md
---
title: "Kendi arşivimi kurmak"
slug: kendi-arsivimi-kurmak
description: "Statik yayın sistemi hakkında kısa notlar."
date: "2026-12-10"
category: Infrastructure
tags: [astro, git]
draft: false
featured: false
language: tr
---

## İlk bölüm

Merhaba, internet.

![Markdown dosyalarının statik çıktıya dönüşümünü gösteren diyagram](/media/kendi-arsivimi-kurmak/build.png)
```

`updatedAt` isteğe bağlıdır ve ilk yayın tarihiyle aynı ya da daha geç olabilir. `language` alanı `tr` veya `en` kabul eder. `featured` içerik modelinde ayrılmış bir alandır. Arşivin sırası yayın tarihine göre belirlenir. Başlıkların bağlantılarını, tabloları, dipnotları ve işaretlenecek listeleri GFM ile yazabilirsiniz. Ham HTML devre dışıdır.

Bir görseli `assets/posts/<slug>/build.png` altına koyun ve Markdown içinde `/media/<slug>/build.png` kullanın. Yalnızca yayınlanan yazının referans verdiği görseller çıktıya alınır. Görsellerde açıklayıcı alt metin kullanın. Doğrulayıcı 8 MiB ve 32 megapiksel sınırı uygular. CMS PNG, JPEG ve WebP yüklemelerini en fazla 2048 px boyutunda WebP olarak, dosya üstverisini kaldırarak saklar. Sitedeki statik varlıklar ve yazı tipleri yereldir.

## Manuel yayın ve Git kurulumu

İlk kurulum için kendi GitHub deponuzu oluşturun, Git kimliğinizi ayarlayın ve SSH anahtarı veya sistem credential helper kullanın. Dizin henüz bir depo değilse `git init -b main` çalıştırın. Aşağıdaki örnek komutlarda kendi depo adresinizi kullanın.

```sh
git remote add origin git@github.com:USERNAME/REPOSITORY.git
git add -- .github apps assets content scripts shared tests .gitignore .nvmrc AGENTS.md README.md package.json package-lock.json yarn.lock site.config.ts
git diff --cached --stat
git commit -m "Initial archive"
git push -u origin main
```

Sonraki manuel yayınlar için şu akışı kullanın.

```sh
npm run check
npm test
npm run build
git add -- content/posts/kendi-arsivimi-kurmak.md assets/posts/kendi-arsivimi-kurmak/build.png
git diff --cached
git commit -m "content: publish kendi-arsivimi-kurmak"
git push
```

Yazıda görsel yoksa komuttan görsel yolunu çıkarın. Doğrudan `main` dalına push yetkisi yoksa manuel değişiklikleri normal pull request yoluyla gönderin.

## CMS ile yazma ve yayınlama

- **New article** ile yerel taslak açın veya yayınlanmış bir yazıya tıklayıp bir düzenleme taslağı oluşturun.
- **Frontmatter** bölümünden bilgileri düzenleyin. Slug, Türkçe karakterler normalize edilerek oluşturulur. Başlığın sonradan değişmesi mevcut slug'ı korur. **Raw Markdown** ile dosyanın tamamını düzenleyebilirsiniz.
- **Split**, **Edit** ve **Preview** görünümlerini kullanın. CodeMirror içinde biçimlendirme araçları, görsel seçme, sürükleme ve panodan yapıştırma çalışır. Görsel için alt metin girip eklemeyi onaylayın.
- Taslaklar otomatik kaydedilir. **Save as draft** veya Ctrl/⌘+S ile kaydı hemen çalıştırın. Tam ekran düzeninden Escape ile çıkabilirsiniz.
- **Publish** doğrulamayı çalıştırır. CMS, `main` dalının origin ile aynı commit üzerinde olduğunu ve Git'te çakışma veya devam eden işlem bulunmadığını kontrol eder. Önceden stage edilmiş değişikliklerinizi bitirin. İlgisiz unstaged ve untracked değişiklikler yerinde kalır.
- CMS aday dosyaları ayrı Git indeksi ve geçici dizinde hazırlar. Çalışan projedeki bağımlılıkları kullanarak, son commit ve aday dosyalar üzerinden içerik doğrulaması, site tip kontrolü, Astro derlemesi ve Pagefind indekslemesi yapar.
- **Commit and push** onayı sonrası yalnızca farkta gösterilen yazı ve görseller commit edilir. Bağlantı veya Git kuralı push'u engellerse commit yerelde kalır, taslak korunur. Açık oturumdaki **Retry push** aynı commit'i dener. Sunucu yeniden başladıysa Git durumunu ve commit'i inceleyip normal Git ile devam edin.
- **./posts/** listesindeki **Delete…** yayımlanmış yazı ve Markdown'da referans verilen görseller için silme önizlemesi açar. **Delete and push** bu dosyaları tek commit ile kaldırır. Silinen sürüme Git geçmişinden erişebilirsiniz.
- Push sonucunu CMS'de, Pages dağıtım sonucunu GitHub Actions'da izleyin. CMS incelemesi 15 dakika geçerlidir. Yerel Git hook'ları CMS'nin Git işlemlerinde devre dışıdır. Git ile manuel yayın kendi Git ayarlarınızı kullanır. Yayın öncesi olası anahtarların bazı yaygın biçimleri denetlenir. Farkı incelerken dosyaların ve görsellerin içeriğini kontrol edin.

## GitHub Pages

1. GitHub’da **Settings → Pages → Build and deployment → Source** altında **GitHub Actions** seçin.
2. `site.config.ts` içindeki `name`, `nickname`, `hostname`, açıklama, sosyal bağlantılar ve isteğe bağlı `repository` adresini ayarlayın.
3. `main` dalına ilk projeyi gönderin ve **Actions → Deploy the archive to GitHub Pages** çalışmasını kontrol edin. Workflow gerçek Pages origin ve base path değerlerini GitHub’dan alır.

Yerelde `domain` ve `basePath` kullanılır. Örneğin alt dizin derlemesini bu komutlarla inceleyin.

```sh
SITE_URL=https://username.github.io SITE_BASE=/repository/ npm run build
SITE_URL=https://username.github.io SITE_BASE=/repository/ npm run preview
```

`username.github.io` deposu ve kökten servis edilen özel alan adları için base path `/` olur. Özel alan adı için önce DNS ve **Settings → Pages → Custom domain** ayarını tamamlayın. `customDomain` değerini protokolsüz hostname olarak girerseniz derleme bu adı, kök base path'i ve `CNAME` dosyasını kullanır. Özel workflow ile GitHub Pages alan adı için yetkili ayar GitHub’daki Pages ayarıdır. GitHub’ın doğrulama ve HTTPS adımlarını ilgili ayarlarda tamamlayın. [Astro ile GitHub Pages](https://docs.astro.build/en/guides/deploy/github/) · [GitHub Pages özel alan adı kurulumu](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site)

## Tema, dil ve taslak gizliliği

`shared/theme.css` ortak renk değişkenlerini, `shared/article.css` yazı görünümünü, site ve admin CSS dosyaları kendi sayfa düzenlerini içerir. IBM Plex Mono bağımlılık üzerinden self-host edilir. Site, standart bağlantılarla JavaScript kapalıyken gezilebilir. Tam metin araması ve kod kopyalama küçük istemci betikleri kullanır.

Arama sayfasında English ve Türkçe indeksleri arasında geçiş yapılabilir. Yazı dili HTML `lang` alanına ve arama indeksine yansır. Genel arşiv navigasyonu İngilizcedir.

**Gizli taslaklar için `.local-drafts/` kullanın.** `draft: true` işareti statik siteden, RSS’ten ve arama indeksinden içeriği çıkarır. Git’e eklenen bir dosya ise depo geçmişinden okunabilir. Yerel taslakların, görsellerin ve `.env` dosyalarının ignore kurallarını koruyun.

## Yedekleme ve geri yükleme

Yayınlanmış içeriği ve yapılandırmayı Git deponuzdan geri getirin. Gerekirse ayrı diskte bir depo kopyası veya Git bundle saklayın. Yerel taslakları yedeklemek için CMS kapalıyken `.local-drafts/` dizininin tamamını özel bir konuma kopyalayın. Geri yüklerken yeni klonda ilk kurulumdan sonra bu dizini yerine koyun. Düzenleme taslağı hazırlanırken kullanılan kaynak commit'e dönmek, taslak ile yazının sürümlerini karşılaştırmayı kolaylaştırır.
