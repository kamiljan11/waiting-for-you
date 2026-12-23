# Why it is built this way

**Everything runs inside the mod.** There is no separate collector that has to be scheduled. A mod can read files, run `gh`, keep a store that all conversations share, and it has a clock. So there is nothing to set up on three operating systems, nothing that can stop unnoticed, and removing the mod removes everything. The price: nothing is collected while no conversation is open, and then nobody is there to read it either.

**Claude writes the card, nobody digs through transcripts.** The conversation that needs the decision knows best what it is about, so it gets a tool with fields for the question, the meaning, the choices and the advice. Reading transcripts afterwards would mean guessing from technical text, depending on a file format that is not documented, and reading far more of your conversations than needed. The closing question of an answer is the fallback for when Claude forgets the tool. It ranks last and never raises the line above the message box. In the one trial by hand Claude used the tool when it was asked to leave a question; how often it does so unasked is not known yet.

**An answer is a draft.** The store is an ordinary file, and any program you run could write into it. If answers were sent by themselves, such a program could make decisions in your name. So the store only ever fills the message box, and your Enter is the decision.

**The panel tells Claude nothing.** One conversation should not learn what the others are about. The tool answers with the card's own id and nothing else.

**Programs hand over files, not code.** The inbox works with every language and needs no change to the mod, and a broken file cannot break the panel.

**One settings file instead of Claude Code's plugin options.** It works the same in the terminal and the desktop app, lies next to the list and the inbox, and Claude can edit it for you.
