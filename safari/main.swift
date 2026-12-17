import AppKit

let app = NSApplication.shared
DispatchQueue.main.async { app.terminate(nil) }
app.run()
