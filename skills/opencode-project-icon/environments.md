# Environments

An **environment** is one OpenCode server the user works with: this machine, WSL beside Windows, a remote computer. Each server stores its own icons. `~/.config/opencode-project-icon/environments.json` lists them; without that file the scripts know the local server only and draw no frames.

```json
{
  "environments": [
    { "name": "WSL", "frame": ["#f97316", "#a21caf"] },
    { "name": "Windows", "frame": ["#f97316"], "cli": "/mnt/c/Users/me/AppData/Roaming/*/cli/*/opencode-cli.exe" },
    { "name": "Workshop", "frame": ["#22c55e"], "url": "https://workshop.example", "passwordFile": "~/.config/opencode/secrets/workshop.password" }
  ]
}
```

| Field | Meaning |
|---|---|
| `name` | What the user calls it. `--env <name>` and `"env"` in `spec.json` refer to it. |
| `frame` | Optional. One colour for the machine; a second one below it for a system inside that machine, such as WSL. |
| `url` | A remote server, with `passwordFile` if it asks for a password. |
| `cli` | Another OpenCode CLI on this machine that knows its own server, such as the Windows one seen from WSL. It needs no password. May be a pattern, since the path holds the version; the newest match counts. |

An entry with neither `url` nor `cli` is the server `opencode` talks to here.

## Add an environment

1. Ask the user which servers they see in the app and what they call them. To find the Windows CLI, look at the path of the running `opencode-cli` process.
2. Agree on the frame. One colour per machine, away from the other machines' colours; every system inside machines gets the same second colour.
3. The password goes from the user to the file without passing through you. Give them this to run in their own terminal, with the path from `passwordFile`:

   ```sh
   (umask 077; read -rsp 'Password: ' p && printf %s "$p" > ~/.config/opencode/secrets/workshop.password)
   ```

   Ask whether the file should stay for next time or be deleted at the end.
4. Run `ICONS list --env <name>`. Done when it prints that server's projects.

## Frame existing icons

After adding an environment or changing its colours, build every icon there again: one entry per project with `"image": "current"`, its stored colour and its `env`. An SVG framed by this skill gets the new frame in place of the old one. A framed PNG cannot be unframed: use its original file or the backup instead. The user confirms the replacement as in step 4 of the skill.
