# Humanoid

Yapay zekâ sohbetleri için sonsuz bir kanvas. Her konuşma bir baloncuk; konuşmalar dallara ayrılır, birleşir ve soldaki zihin haritasında ağaç olarak görünür.

## Kurulum (Windows)

1. [Releases](../../releases/latest) sayfasından `Humanoid-Kurulum-x.y.z.exe` dosyasını indir.
2. Çift tıkla. Windows "bilgisayarınızı korudu" uyarısı gösterirse "Ek bilgi", sonra "Yine de çalıştır".
3. Kurulum yönetici izni istemez; Humanoid masaüstüne ve Başlat menüsüne eklenir.

İlk kurulumdan sonra yeni sürümler uygulamanın içinden gelir: üstte "Güncelle" çubuğu çıkar ya da Ayarlar → Güncellemeler.

## Neler var

- Sonsuz kanvas, sürüklenebilir konuşma baloncukları, aynı anda birden çok sohbet penceresi
- Mesajdan dal açma; yeni dal üst konuşmaların bütün mesajlarını görür
- Dalların birbirini fark etmesi ve konuşmaları birleştirme
- NotebookLM tarzı, açılıp kapanan ve sürüklenebilen zihin haritası
- PDF, görsel, Word, PowerPoint, Excel ve metin dosyası ekleme
- Dışa aktarma, kanvasa sabitlenen pencereler, anlamsal yakınlaştırma, dal önerileri
- Aydınlık ve karanlık mod, düşünce havuzu arka planı

## Gizlilik

Konuşmalar ve dosyalar sadece bilgisayarında, `Belgeler\Humanoid` klasöründe saklanır. API anahtarı Windows'un şifrelemesiyle saklanır. Uygulama yalnızca Claude API'ye (mesaj gönderdiğinde) ve güncelleme kontrolü için GitHub'a bağlanır.
