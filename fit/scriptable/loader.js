// つづく（この短いプログラムだけを Scriptable に貼る。本体は自動で最新になる）
const fm = FileManager.local()
const dir = fm.joinPath(fm.documentsDirectory(), "tsuzuku")
const file = fm.joinPath(dir, "main.js")
if (!fm.fileExists(dir)) fm.createDirectory(dir, true)
if (config.runsInApp || !fm.fileExists(file)) {
  try {
    const r = new Request("https://takurosg.github.io/fit/scriptable/main.js")
    r.timeoutInterval = 5
    const s = await r.loadString()
    if (r.response.statusCode === 200 && s.startsWith("// tsuzuku-main")) fm.writeString(file, s)
  } catch (e) {
    if (!fm.fileExists(file)) throw new Error("最初の1回は、ネットにつながる場所で実行してください")
  }
}
const m = { exports: {} }
new Function("module", "args", "config", "Script", fm.readString(file))(m, args, config, Script)
await m.exports.run()
