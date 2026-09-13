// Native runtime hardening helpers for the Electron shell.
// This module intentionally does not alter the existing backend or Web3 protocol logic.
const { clipboard, shell } = require('electron');

function readClipboardText() {
  return clipboard.readText();
}

function writeClipboardText(text) {
  clipboard.writeText(String(text));
  return true;
}

async function openAllowedExternalWeb3(url) {
  await shell.openExternal(url);
  return true;
}

module.exports = Object.freeze({ readClipboardText, writeClipboardText, openAllowedExternalWeb3 });
