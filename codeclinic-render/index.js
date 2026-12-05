const { onCall } = require("firebase-functions/v2/https");
const { region } = require("firebase-functions/v1");
const { handleRequest, cleanupAccount } = require("./backend");
const location = "asia-southeast1";

exports.codeClinic = onCall({ region: location, maxInstances: 3 }, handleRequest);
exports.onAccountDeleted = region(location).runWith({ failurePolicy: true })
  .auth.user().onDelete((account) => cleanupAccount(account.uid));
