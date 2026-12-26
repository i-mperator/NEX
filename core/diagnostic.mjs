// Keep the CLI and the editor on the same one-based source coordinates.
// Imported files carry a simple module name. The root has no name prefix.
export function diagnostic(message,root='') {
  const match=/^(?:(@?[\w.-]+\.nex):)?(\d+):(\d+): ([\s\S]*)$/.exec(message)
  return match ? {file:match[1]||root,line:+match[2],column:+match[3],message:match[4]}
               : {file:root,message}
}
