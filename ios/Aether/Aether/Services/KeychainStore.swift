import Foundation
import Security

public enum KeychainStore {
    private static let service = "com.aether.weather.apikeys"
    private static let account = "external_api_keys_v1"

    public static func saveApiKeys(_ keys: ExternalApiKeys) {
        guard let data = try? JSONEncoder().encode(keys) else { return }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        SecItemDelete(query as CFDictionary)
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }

    public static func loadApiKeys() -> ExternalApiKeys {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess,
              let data = result as? Data,
              let decoded = try? JSONDecoder().decode(ExternalApiKeys.self, from: data) else {
            return ExternalApiKeys()
        }
        return decoded
    }
}
