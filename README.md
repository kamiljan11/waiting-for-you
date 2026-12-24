# Waiting for you

**A side panel for Claude Code that shows every question Claude is waiting for you to answer, from all your conversations, in one place.**

You run several conversations with Claude Code. Three of them stopped hours ago because they need a yes or a no from you, and you have to click through all of them to find out which. This add-on (Claude Code calls it a mod) puts those questions on cards, in plain words. You answer on the card, the answer is typed into the right conversation for you, and you press Enter.

<img src="docs/images/panel.png" width="420" alt="The panel with two cards. The first asks whether the bakery site should show prices, with two answers and a recommendation. The second is a pull request that waits for a review.">

*The names are made up. The picture is drawn from what the mod gives Claude Code to draw; colours and fonts in your window will differ.*

[Polska wersja niżej](#po-polsku)

## Install

You need Claude Code 2.1.335 or newer **and Git**, which Claude Code uses to fetch the add-on. Check with `git --version`. On Windows install [Git for Windows](https://git-scm.com/downloads/win); on macOS and Linux get it from [git-scm.com](https://git-scm.com/downloads) if the command is missing. The steps are the same on Windows, macOS and Linux.

A mod is a program that runs with your rights. Read [what this one does](#privacy) first, or let Claude Code list it: clone this page and run `claude plugin validate .` in the folder.

**In a terminal** (`claude --version` shows your version):

1. Start `claude` and type:

   ```
   /plugin install waiting-for-you --marketplace kamiljan11/waiting-for-you
   ```

2. From version 2.1.339 on it installs right away. An older one first asks whether to add the marketplace (that is this page on GitHub): type `y`. Then it asks for a scope: choose "user", so that it works in all your projects.
3. Type `/waiting`. The panel opens beside the conversation.

**In the desktop app:**

If you also have `claude` in a terminal, install it there: the app uses the same plugins. Without a terminal:

1. In the **Code** tab, click **+** next to the message box, then **Add plugins** (or **Plugins**, then **Browse plugins**).
2. Add the marketplace `kamiljan11/waiting-for-you` there and choose the plugin "waiting-for-you" for your user account.
3. Start a new conversation and type `/waiting`. It has to be a local one: plugins do not run in WSL conversations of the app.

**From PowerShell, Terminal or bash**, without opening Claude Code (2.1.292 or newer):

```
claude plugin install waiting-for-you --marketplace kamiljan11/waiting-for-you
```

Conversations that were open before need `/reload-plugins` or a restart.

Update: `claude plugin update waiting-for-you@waiting-for-you`. Remove: `claude plugin uninstall waiting-for-you@waiting-for-you`. Your list and settings in `.claude/waiting-for-you` stay; delete that folder yourself if you do not want them.

## What you see

| Where it comes from | When there is a card |
|---|---|
| **Your conversations** | Claude stops and needs a decision. It writes the card itself: the question, what it is about, the choices and what each one leads to, a recommendation. |
| | An answer ended with a question and you did not reply for ten minutes. This card holds only the question. |
| **Pull requests** (proposed changes on GitHub) | Somebody asks for your review. The ones you opened yourself are listed together on one card. Works only if you use GitHub's program [`gh`](https://cli.github.com) and are signed in to it. |
| **Your own list** | You wrote a line in a text file, see below. |
| **Your programs** | Another program on your computer can add cards, see [how to write a source](docs/WRITE-A-SOURCE.md). |

On a card you can pick an answer, write your own, ask Claude to explain it, hide it until tomorrow or mark it as done. "Answer here instead" gives the job to the conversation you are in, not to the one that asked. When something new comes in, one line above the message box says so. `/waiting off` turns that line off, `/waiting on` turns it on.

**Nothing is sent by itself.** Your answer goes into the message box of the conversation that asked, as soon as that conversation is open and the box is empty. You read it and press Enter. If it does not appear, the panel has a button that copies it.

<img src="docs/images/answer.png" width="560" alt="The message box of the conversation that asked. It holds the text: My answer to “Should the bakery site show prices?”: Show prices. The line above says: Press Enter to send it.">

## Your own list

Make the file `decisions.md` in the folder `.claude/waiting-for-you` in your home folder. Every open checkbox is a card. Save it as UTF-8, which today's editors do by themselves. The lines below it are optional:

```markdown
- [ ] Renew the domain cake-corner.example?
  - About: It is the address of the bakery's site.
  - Why now: It ends on 1 March.
  - Option: Renew for a year -> The site stays as it is.
  - Option: Let it go -> The address is free for anybody.
  - Recommend: Renew for a year -> It costs less than moving.
  - Urgent
- [ ] Which photo goes on the front page?
```

"Done" on the card ticks the box in the file.

## Settings

There is one file, and you only need it to change something: `settings.json` in the same folder. [`examples/settings.json`](examples/settings.json) shows the fields with their defaults. A change takes effect within a minute.

| Field | Default | Meaning |
|---|---|---|
| `language` | your system's | `"en"` or `"pl"` |
| `firstCards` | `5` | cards shown before "Show the rest" |
| `conversations` | `true` | `false`: no cards from conversations (needs a restart of Claude Code) |
| `questionAfterMinutes` | `10` | how long a question at the end of an answer waits before it becomes a card |
| `keepDays` | `14` | after this many days a card from a conversation goes away |
| `pullRequests` | `"auto"` | `false`: never ask GitHub. `true`: also say so when `gh` is missing |
| `lists` | `decisions.md` in this folder | the Markdown files with your own decisions; `~` is your home folder |
| `inbox` | `true` | `false`: no cards from your programs |

The folder is `C:\Users\<you>\.claude\waiting-for-you` on Windows and `~/.claude/waiting-for-you` on macOS and Linux. If you set `CLAUDE_CONFIG_DIR`, the folder is inside that one. Write paths in the settings with `/`, on Windows too: `"C:/Users/you/notes.md"`.

Windows hides file endings, so Notepad may make `settings.json.txt`. Choose "All files" when you save, or ask Claude to write the file for you.

## Privacy

- **It has no server, no account and no statistics.** The author receives nothing.
- **One thing uses the network:** every ten minutes at most, your own `gh` program asks GitHub for your open pull requests. `gh` uses its own sign-in, which this mod never sees. `"pullRequests": false` stops it.
- **It reads:** the last answer of a conversation as it ends, to see whether it closes with a question; and its own settings, your lists and the files from your programs. It does not read old conversations, your project files or passwords.
- **It writes:** the cards (with the name and folder of the conversation that asks), your answers and what you closed, as plain text in Claude Code's own plugin store on your computer (`.claude/plugins/store`), and the tick in your list.
- **Claude does not see the panel.** It can add a card, close its own card and open the panel when you ask, but it is never told what else is on it. A card reaches another conversation only when you send it there with Enter.
- **Cost:** no model calls of its own. The description of the tool takes about 500 tokens in each conversation.

Do not put passwords on cards. Claude is told not to, but the store is an ordinary file.

## What it cannot do

- It knows only conversations that ran after you installed it, on this computer, with this Claude Code folder.
- Claude decides when to write a card. If it forgets, the question at the end of its answer is the safety net, and that is a guess from the text.
- A question you settled somewhere else stays until you press "Done" or its days run out.
- It cannot switch to the other conversation for you. The card names it. Click "Details" to copy the command that opens it.
- In the app it works in local conversations, not in WSL or cloud ones.
- It is new, and nobody has used it day by day yet. Please [report](https://github.com/kamiljan11/waiting-for-you/issues) what does not work for you.

## What has been tried

| | |
|---|---|
| **By hand, once**, in a terminal on Linux (Claude Code 2.1.357) | `/waiting` opened the panel. The card about pull requests came by itself. Asked to leave a question for the user, Claude wrote the whole card: what it is about, two choices with their effects, a recommendation. The line above the message box appeared. After an answer typed in the conversation, Claude took the card off. `/waiting off` and `on` were accepted. |
| **Only by automatic tests**, which run on Claude Code's own mod engine | The buttons and the answer field on a card, an answer that goes to another conversation, your own list, files from your programs. |
| **Not yet** | The desktop app, VS Code, Windows, macOS, installing from this page and removing it. |

For the trial the mod was loaded from a folder, not installed.

If the installation fails with `Executable not found in $PATH: "git"`, install Git and run it again. If nothing happens after the installation, check the version first: an older Claude Code skips the mod, often without a message. If Windows says `Command 'git' not found`, install Git for Windows, open a new terminal and try again. [More help](https://code.claude.com/docs/en/plugins/mods/troubleshoot).

## For developers

No dependencies. `hooks/register.tsx` is the entry, `hooks/sources/` holds one file per source, `hooks/texts.ts` every word on the screen. Tests: `claude plugin test .` and `python3 examples/test_disk_space.py` (`python` on Windows). The reasons behind the design are in [docs/DESIGN.md](docs/DESIGN.md).

## Contact

Report a problem in [Issues](https://github.com/kamiljan11/waiting-for-you/issues) or write to hello@kamiljan.com.

## Po polsku

**Panel boczny do Claude Code, który pokazuje w jednym miejscu wszystkie pytania, w których Claude czeka na Twoją decyzję.**

Masz kilka otwartych rozmów z Claude. Trzy stoją od godzin, bo potrzebują Twojego „tak” albo „nie”, a Ty musisz przeklikać wszystkie, żeby się o tym dowiedzieć. Dodatek zbiera te pytania na kartach, prostymi słowami: o co chodzi, jakie masz możliwości, czym skończy się każda z nich i co radzi Claude. Odpowiadasz na karcie, a odpowiedź sama wpisuje się do właściwej rozmowy. Nic się nie wysyła bez Ciebie: czytasz ją w polu wiadomości i naciskasz Enter.

Potrzebujesz Claude Code 2.1.335 lub nowszego, **oraz programu Git**, bo Claude Code pobiera nim dodatek (sprawdź: `git --version`; w Windows [Git for Windows](https://git-scm.com/downloads/win), w macOS i Linuksie [git-scm.com](https://git-scm.com/downloads), jeśli go brakuje). Kroki są takie same w Windows, macOS i Linuksie.

W terminalu:

1. Uruchom `claude` i wpisz `/plugin install waiting-for-you --marketplace kamiljan11/waiting-for-you`
2. Od wersji 2.1.339 dodatek instaluje się od razu. Starsza zapyta o dodanie źródła (wpisz `y`) i o zakres (wybierz „user”, wtedy działa we wszystkich projektach).
3. Wpisz `/waiting`. Panel otworzy się obok rozmowy.

Aplikacja na komputer używa tych samych dodatków, więc jeśli masz `claude` w terminalu, zainstaluj go tam. Bez terminala: w zakładce **Code** kliknij **+** obok pola wiadomości, potem **Add plugins** (albo **Plugins** i **Browse plugins**), dodaj źródło `kamiljan11/waiting-for-you` i wybierz „waiting-for-you”. W nowej rozmowie wpisz `/waiting`.

Jeśli masz system po polsku, panel też będzie po polsku. Możesz to też ustawić: w folderze `.claude/waiting-for-you` w swoim folderze domowym utwórz plik `settings.json` o treści `{"language": "pl"}`.

Dodatek nie ma serwera ani statystyk i niczego nie wysyła autorowi. Z internetu korzysta tylko w jednym przypadku: jeśli używasz programu `gh`, pyta on GitHuba o Twoje otwarte pull requesty (propozycje zmian). Wyłącza to `{"pullRequests": false}`.

Dodatek jest nowy i nikt nie używał go jeszcze na co dzień. Raz wypróbowano go ręcznie, w terminalu na Linuksie: panel się otworzył, Claude napisał kartę z pytaniem i zdjął ją po odpowiedzi wpisanej w rozmowie. Przyciski na karcie i odpowiedź dla innej rozmowy sprawdziły tylko testy automatyczne. Aplikacji, Windowsa, macOS i instalacji z tej strony nikt jeszcze nie próbował. [Daj znać](https://github.com/kamiljan11/waiting-for-you/issues), jeśli coś nie zadziała, albo napisz na hello@kamiljan.com.

## License

[MIT](LICENSE), Kamil Jan
