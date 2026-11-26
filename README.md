# Risturnante

Avvia il wizard sul database partendo dalla struttura dei gruppi di lavoro.

Il documento allegato (Consulenza tecnica v4) è la specifica di riferimento. Decisioni già prese:
- Un tenant è un gruppo di locali. Ogni locale ha i propri gruppi di lavoro (Sala, Cucina, Pizzeria, Bar/Colazioni), aree operative, fasce di servizio e mansioni.
- Solo i manager leggono employment_contracts.
- Ferie e permessi si contano in ore, con decimali espressi in centesimi.
- I dati di affluenza arrivano in un secondo momento, non ora.
- Il manager vede tutto il gruppo di locali.
- Il responsabile vede e modifica i turni del proprio gruppo di lavoro su tutti i locali del gruppo, senza dati sensibili: paga, contratti, dati previsti dalla normativa e movimenti del libro ferie. Vede solo il saldo ferie residuo dei collaboratori del suo gruppo.
- Configurazione (offset, chiusure, fasce) con versioni che hanno una data di efficacia; i turni passati non cambiano.
- Rollover stagionale, definito per periodi con date di inizio e fine.
- Il manager può modificare tutte le settimane confermate; il responsabile solo quelle del proprio gruppo. Ogni modifica richiede un motivo (ferie, permesso, malattia, altro) e viene tracciata. Solo ferie e permessi scalano ore dal rispettivo cumulo.
- Il wizard di configurazione ha sei passi, con preset per tipologia di locale e salvataggio a ogni passo.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://risturnante.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a934bd66-b3db-4521-aba8-077a9843ffaf).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
