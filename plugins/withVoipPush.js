const { withAppDelegate } = require('@expo/config-plugins');

const SWIFT_EXTENSION = `
extension AppDelegate: PKPushRegistryDelegate {
  public func pushRegistry(_ registry: PKPushRegistry, didUpdate credentials: PKPushCredentials, for type: PKPushType) {
    RNVoipPushNotificationManager.didUpdatePushCredentials(credentials, forType: type.rawValue)
  }

  public func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
    RNVoipPushNotificationManager.didInvalidatePushToken(forType: type.rawValue)
  }

  public func pushRegistry(
    _ registry: PKPushRegistry,
    didReceiveIncomingPushWith payload: PKPushPayload,
    for type: PKPushType,
    completion: @escaping () -> Void
  ) {
    let info = payload.dictionaryPayload
    let uuid = info["uuid"] as? String ?? UUID().uuidString
    let callerName = info["callerName"] as? String ?? "Tribeo"
    let handle = info["handle"] as? String ?? callerName
    let hasVideo = info["hasVideo"] as? Bool ?? false
    RNVoipPushNotificationManager.addCompletionHandler(uuid, completionHandler: completion)
    RNVoipPushNotificationManager.didReceiveIncomingPush(with: payload, forType: type.rawValue)
    RNCallKeep.reportNewIncomingCall(
      uuid,
      handle: handle,
      handleType: "generic",
      hasVideo: hasVideo,
      localizedCallerName: callerName,
      supportsHolding: false,
      supportsDTMF: false,
      supportsGrouping: false,
      supportsUngrouping: false,
      fromPushKit: true,
      payload: info,
      withCompletionHandler: nil
    )
    completion()
  }
}
`;

function withVoipPush(config) {
  return withAppDelegate(config, (mod) => {
    if (mod.modResults.language !== 'swift') return mod;
    let contents = mod.modResults.contents;
    if (!contents.includes('PKPushRegistryDelegate')) {
      contents = contents.replace(
        /^(import .+\n)+/m,
        (imports) => `${imports}import PushKit\nimport RNCallKeep\nimport RNVoipPushNotification\n`,
      );
      contents = contents.replace(
        'return super.application(',
        'RNVoipPushNotificationManager.voipRegistration()\n    return super.application(',
      );
      contents += SWIFT_EXTENSION;
    }
    mod.modResults.contents = contents;
    return mod;
  });
}

module.exports = withVoipPush;
