/** P04 #13 / B-R4 — reference criterion: exactly one successful outcome. Harness only. */

function exactlyOneSuccess(results) {
  if (!Array.isArray(results)) return false;
  return results.filter((r) => r && r.ok === true).length === 1;
}

module.exports = { exactlyOneSuccess };