# Hádaj slová

Jednoduchá slovenská slovná hra pre rodinu a kamarátov. Vyberte kategóriu, dohodnite sa, kto háda a kto dáva nápovedy, nastavte čas a skúste uhádnuť čo najviac slov.

Hra je dostupná na: https://svajo.github.io/word-game-sk/

## Lokálne spustenie

```powershell
python -m http.server 8000
```

Potom otvorte `http://localhost:8000`.

## Ako hrať

Hráči si sami určia, kto vidí slovo, kto háda a kto dáva nápovedy. V hre si možno vybrať kategóriu, meno hádajúceho, náročnosť a dĺžku kola. K dispozícii sú prednastavené časy aj vlastný čas od 0 do 20 minút s voľbou sekúnd po 15 sekundách.

Pravidlá si prispôsobte podľa seba. Ako bežné pravidlá odporúčame:

- V nápovede nepoužívajte žiadnu časť hľadaného slova, ani jeho koreň či odvodený tvar.
- Nepomáhajte si prvým písmenom, hláskovaním ani tým, že sa slovo „začína ako“ iné slovo.
- Keď sa zaseknete, slovo preskočte a skúste ďalšie.

Počas kola možno zapnúť alebo vypnúť zvukové a vizuálne efekty. Po skončení sa zobrazí skóre, poradie medzi kolami s rovnakým časom a náročnosťou, aj v rámci kategórie a rekapitulácia s náročnosťou, výsledkom a časom pri každom slove. Tlačidlo na rýchle opakovanie spustí ďalšie kolo s rovnakou kategóriou, menom, náročnosťou a časom.

## Výsledky a uložené slová

Výsledky dokončených kôl sa ukladajú v `localStorage` tohto prehliadača; história uchováva najviac 500 výsledkov. V okne výsledkov možno záznamy filtrovať, zoradiť a stránkovať po 10. Filter náročnosti zahŕňa aj staršie kolá označené „Bez úrovne“. Kolo ukončené tlačidlom **Skončiť hru** sa do histórie výsledkov neuloží.

Zobrazené slová sa ukladajú osobitne v `sessionStorage` a v rámci série sa neopakujú ani po obnovení stránky. Platí to aj pre preskočené slová a slovo zobrazené pri konci kola. Po vyčerpaní kategórie treba vybrať inú alebo na úvodnej obrazovke povoliť opakovanie a vynulovať počítadlo. Používané mená hádajúcich a nastavenia zvuku a efektov sa takisto uchovávajú v tomto prehliadači.

## Vysvetlenia slov

Každé slovo má krátke vysvetlenie, ktoré sa počas kola automaticky zobrazí pod slovom ako dodatočná informácia alebo nápoveda. Vysvetlenia sú v `data/word_descriptions.json`; kľúč musí presne zodpovedať slovu v `data/words.json` vrátane diakritiky a veľkých písmen. Jedno vysvetlenie sa používa vo všetkých kategóriách, v ktorých sa dané slovo nachádza.

```json
{
    "Franz Kafka": {
        "description": "Pražský spisovateľ píšuci po nemecky, autor diel Proces a Premena.",
        "source": "https://en.wikipedia.org/wiki/Franz_Kafka"
    }
}
```

Vysvetlenie má byť krátka slovenská veta (najviac 160 znakov), napísaná vlastnými slovami a overená podľa uvedeného zdroja. Uprednostňujte stabilné fakty a jeden rozpoznateľný detail. Pri nejednoznačných názvoch najprv overte, čo označujú. Odkaz na zdroj slúži na údržbu dát; hra počas kola nenačítava externé stránky. Ak slovo vysvetlenie nemá alebo voliteľný súbor nie je dostupný, zobrazí sa iba slovo.

## Náročnosť slov

V `data/word_difficulty.json` má každé slovo jeden odhad náročnosti: `ľahké`, `stredné` alebo `náročné`. Zohľadnite, ako dobre môže slovenský hráč slovo poznať a ako ľahko sa dá odlíšiť od podobných hesiel. Úroveň platí vo všetkých kategóriách, v ktorých sa slovo nachádza. Pred kolom si hráči zvolia jednu z piatich úrovní.

| Úroveň | Ľahké | Stredné | Náročné |
| --- | ---: | ---: | ---: |
| 1 | 100 % | 0 % | 0 % |
| 2 | 50 % | 50 % | 0 % |
| 3 | 25 % | 50 % | 25 % |
| 4 | 0 % | 50 % | 50 % |
| 5 | 0 % | 0 % | 100 % |

Hra dodržiava zvolený pomer v celých skupinách po jednom, dvoch alebo štyroch slovách a v rámci každej skupiny ich poradie premieša. Keď požadovaná náročnosť už nemá nevidené slová, hra vezme slovo z najľahšej skupiny, v ktorej ešte niečo zostalo.

## Kontroly

Bez inštalácie ďalších balíkov:

```powershell
node --check script.js
node tests/game.test.js
```

Kontroly overujú slovník, úplnosť vysvetlení a náročnosti, neopakovanie slov medzi kategóriami, obnovenie a vynulovanie série, skórovanie, časový limit, zatvorenie dialógu pri konci kola a pokračovanie hry pri chybe načítania voliteľných dát alebo úložiska.
