---
name: worktree-only
description: Änderungen isoliert in einem eigenen Worktree durchführen und den Integrationsbranch dort belassen.
disable-model-invocation: true
---

# Worktree-only

Führe den beauftragten Arbeitsumfang ausschließlich in einem eigenen Git-Worktree aus. Das aktive Arbeitsverzeichnis des Nutzers bleibt währenddessen für ihn und andere Sessions frei.

## Ablauf

1. **Ausgangslage prüfen.** Lies die Projektanweisungen und prüfe Git-Status, Branch und vorhandene Worktrees. Behandle uncommittete Änderungen und unbekannte Dateien als fremde Arbeit: Frage nach, ob diese in den Worktree mitgenommen oder aufgeräumt werden sollen.
2. **Worktree samt Integrationsbranch bereitstellen.** Erzeuge einen eigenen, aufgabenbezogenen Worktree. Lege darin vor der ersten Änderung einen eigenen Integrationsbranch an; arbeite nicht detached und verwende keinen Branch, der in einem anderen Worktree ausgecheckt ist. Bei parallelen Teilaufgaben bleiben auch deren Änderungen in separaten Worktrees und werden nur in den Integrationsbranch dieses Auftrags übernommen.
3. **Isoliert arbeiten.** Bearbeite Dateien, führe Befehle, Tests und Reviews im Auftrags-Worktree aus. Prüfe vor jedem Schreibbefehl das Arbeitsverzeichnis. Das ursprüngliche Arbeitsverzeichnis und andere Worktrees bleiben unangetastet.
4. **Abschluss prüfen.** Stelle sicher, dass alle Änderungen im Integrationsbranch des Worktrees liegen und die passenden Prüfungen gelaufen sind. Wenn kein Worktree oder Branch sicher bereitgestellt werden kann, ändere keine Dateien und bitte den Nutzer um Klärung.
5. **Übergeben, nicht aufräumen.** Melde den Abschluss mit Worktree-Pfad, Branch, Änderungen und Prüfergebnis. Lass Worktree und Branch bestehen, damit der Nutzer sie prüfen und weiterverwenden kann. Commit, Push, Merge, Cherry-pick, Worktree-Wechsel oder -Entfernung erfolgen nur bei ausdrücklichem Auftrag.

## Fertig-Kriterium

Die Arbeit ist erst abgeschlossen, wenn die Änderungen ausschließlich im aufgabenbezogenen Worktree liegen, der Integrationsbranch dort erhalten ist, die Prüfungen ausgeführt oder konkret als nicht ausführbar benannt sind und der Nutzer Pfad sowie Branch kennt.
