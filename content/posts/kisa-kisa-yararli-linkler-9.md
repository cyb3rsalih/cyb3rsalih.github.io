---
title: "Kısa Kısa — Yararlı Linkler #9 (Bug Bounty Dünyası ve 3 Güzel Kitap Önerisi)"
description: Bug Bounty Dünyası
date: 2019-11-24
draft: false
category: Link Derlemeleri
language: tr
slug: kisa-kisa-yararli-linkler-9
tags: []
featured: false
---

## Kısa Kısa — Yararlı Linkler \#8 (Bug Bounty Dünyası ve 3 Güzel Kitap Önerisi)

![Yazı görseli 1 · Kısa Kısa — Yararlı Linkler \#9 (Bug Bounty Dünyası ve 3 Güzel Kitap Önerisi)](/media/kisa-kisa-yararli-linkler-9/image-01.jpg)

*Photo by [Markus Spiske](https://unsplash.com/@markusspiske) on [Unsplash](https://unsplash.com/s/photos/cyber)*

## Bug Bounty Dünyası

### Platformlar

[Önceki yazımda](/posts/kisa-kisa-yararli-linkler-7/) sadece 1 siteden kısaca bahsettiğim bug bounty dünyası zannettiğimden çok daha aktifmiş. Son bir kaç ayda bu konuda ulaşabildiğim kaynakları burada toparlamaya çalışacağım.

Başlamadan kısaca Bug Bounty hakkında kısa tek cümlelik bir bilgi verelim: Bulunan güvenlik açıklarının para ile ödüllendirildiği programlardan bahsediyoruz.

[**hackerone.com**](https://www.hackerone.com/) bu alanda lider olarak gördüğüm platformlardan. Hem eğitim videoları, hem pratik yapmanızı sağlayacak hacker101.com CTF yarışmalarını bulunduruyor. CTF yarışmalarında kazandığınız puanlar, sitelerden özel davetler almanızı sağlıyor.

- [**Bugcrowd.com**](https://www.bugcrowd.com/) ise daha çok eğitim videolarıyla öne çıkmış. Ayrıca içinde bir de forum platformu var.
- [**intigriti.com**](https://www.intigriti.com/) da bünyesinde çok fazla hedef site barındırıyor. Ayrıca sosyal medya üzerinde yayınladığı yarışmalarla çeşitli ödüller dağıtıyor.
- [**millihacker.com**](https://www.millihacker.com/) tahmin edeceğiniz gibi yerli bir bug bounty platformu.

### Sosyal Medya

Gördüğüm kadarıyla Bug bounty üzerine kaliteli yayınlar yapan çok az kanal var.

- [**Nahamsec**](https://www.youtube.com/channel/UCCZDt7MuC3Hzs6IH4xODLBw) twitch yayınlarında bazen CTF Challenge çözüyor, bazen kullandığı araçları anlatıyor, bazen gerçek bir hedef üzerinde bilgi toplama faaliyeti yapıyor, bazense oyun oynuyor.
- [**STÖK**](https://www.youtube.com/channel/UCQN2DsjnYH60SFBIA6IkNwg) bug bounty üzerine videolar yayınlıyor.
- [**Gökay Bekşen**](https://www.youtube.com/user/gokaybeksen) genel olarak siber güvenlik üzerine sohbetler ve eğitim videolar yayınlıyor.
- [**Ali TÜTÜNCÜ**](https://medium.com/u/ca9aca17d5d) ve [**Bugra Eskici**](https://twitter.com/bugraeskici) bug bounty programlarında aktif, imrenerek takip ettiğim iki genç.
- [**\#togetherwehitharder**](https://twitter.com/search?q=%23togetherwehitharder) etiketi altında konuyla alakalı faydalı paylaşımlar bulabilirsiniz.

### **Yardımcı Araçlar**

En baştan söyleyeyim ki, “siteyi yazıyorsun, sana güvenlik açıklarını raporluyor” gibi bir mantıkta çalışan bir araçtan bahsedemeyeceğim. Zaten pek çok programda bu tarz araçların kullanımı kısıtlanıyor. “Biz zaten bu testleri yapıyoruz, biz sizden araçların bulamayacağı hataları bulmanızı istiyoruz” deniyor. Bu araçlar adı üstünde yardımcı bir rolde çalışıyor.

[**BURP**](https://portswigger.net/burp/communitydownload), makinenizden yapılan HTTP isteklerini manipüle etmenizi sağlayan bir uygulama. Ayrıca içerisindeki otomatikleştirme araçlarıyla çalışmalarınızı daha verimli bir şekilde sürdürebiliyorsunuz. BURP community ve professional olmak üzere 2 sürüme sahip. Paralı olan professional sürümü bazı ek özellikler ve ücretsiz sürümdeki bazı araçların full sürümlerini içeriyor.

- [**Jadx**](https://github.com/skylot/jadx), apk dosyalarını kolay bir şekilde decompile etmenizi sağlıyor.
- [**dirsearch**](https://github.com/maurosoria/dirsearch), websiteleri tarayarak gizli kalmış dosyaları açığa çıkarmaya yarıyor.
- [**Sublist3r**](https://github.com/aboul3la/Sublist3r), girdiğiniz adrese ait bulduğu subdomainleri listeliyor.
- [**knockpy**](https://github.com/santiko/KnockPy), subdomain bulan bir başka tool.
- [**crtndstry**](https://github.com/nahamsec/crtndstry), Nahamsec’in [kodlamasını canlı yayında yaptığı](https://www.youtube.com/watch?v=o37L5n6w9BQ) bir subdomain bulma aracı.

## Kitap Önerisi

- [**Web Hacking 101**](https://leanpub.com/web-hacking-101) **(e-kitap) :** Bug Bounty dünyasına adım atmak isteyenlerin başlangıç kitabı olarak okumaları gereken güzel bir kaynak. İçinde sıkça görülen güvenlik açıkları, bu açıkların raporlandığı programlar, bu açıkları bulmak için kullanılan araçlar güzel bir şekilde listelenmiş. Hackerone’a üye olduktan sonra mail adresinize pdf bağlantısı olarak geliyor.
- **Tongue Fu**: Sözlü iletişimlerimizde farkında olmadan pek çok saldırıya maruz kalıyoruz. Bu tarz saldırılardan korunmak ve iletişimi sağlıklı bir şekilde devam ettirebilmek adına herkesin okuması gerektiğini düşündüğüm bir kitap.
- [Tongue Fu Kitap Notlarım I\
  ](/posts/tongue-fu-kitap-notlari-i/)[Tongue Fu Kitap Notlarım II\
  ](/posts/tongue-fu-kitap-notlari-ii/)[Tongue Fu Kitap Notlarım III](/posts/tongue-fu-kitap-notlari-iii/)
- **Dönüşüm:** *“Gregor Samsa bir sabah bunaltıcı düşlerden uyandığında, kendini yatağında dev bir böceğe dönüşmüş olarak buldu”* cümlesiyle başlayan, bir uçak yolculuğunda bitirdiğim garip bir öykü. Alışılmış hikaye anlatım tarzından gerçekten çok farklı. İlk sayfadan itibaren Gregor’un odasına sıkışıp kalıyorsunuz adeta. Her sayfada “Ve kabusundan uyandı….” cümlesini beklerken sayfalar su gibi aktı.

8\. Seriyi de böyle tamamlamış olduk. Yılın son Yararlı Linkler serisi bir derleme yazısı olacak. Bu yıl içinde en fazla kullandığım, işime yarayan linkleri 9. bölümde tekrar listeleyeceğim. Birazda isimlerini unutup önceki serileri karıştırdığım araçlar için bu bölümü oluşturacağım aslında.

[\#9. Derleme serisinde](/posts/kisa-kisa-yararli-linkler-final/) görüşmek üzere…

------------------------------------------------------------------------

### Serinin Diğer Bölümleri

[Kısa Kısa — Yararlı Linkler \#1](/posts/kisa-kisa-yararli-linkler-renkler-online-kurslar/)**\**
[Kısa Kısa — Yararlı Linkler \#2\
](/posts/kisa-kisa-yararli-linkler-2/)[Kısa Kısa — Yararlı Linkler \#3\
](/posts/kisa-kisa-yararli-linkler-3/)[Kısa Kısa — Yararlı Linkler \#4\
](/posts/kisa-kisa-yararli-linkler-4/)[Kısa Kısa — Yararlı Linkler \#5](/posts/kisa-kisa-yararli-linkler-5/)\
[Kısa Kısa — Yararlı Linkler \#6\
](/posts/kisa-kisa-yararli-linkler-6/)[Kısa Kısa — Yararlı Linkler \#7\
](/posts/kisa-kisa-yararli-linkler-7/)[**Kısa Kısa — Yararlı Linkler \#8**](/posts/kisa-kisa-yararli-linkler-9/)**\**
[Kısa Kısa — Yararlı Linkler \#Final](/posts/kisa-kisa-yararli-linkler-final/)
