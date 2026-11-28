import Capacitor
import StoreKit

@objc(StorePurchases)
final class StorePurchases: CAPPlugin, CAPBridgedPlugin {
    let identifier = "StorePurchases"
    let jsName = "StorePurchases"
    let pluginMethods: [CAPPluginMethod] = ["product", "purchase", "transactions", "finish", "manage"].compactMap {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }

    @objc func product(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let id = call.getString("productId") else { call.reject("Missing product."); return }
            do {
                guard AppStore.canMakePayments,
                      let product = try await Product.products(for: [id]).first,
                      isMonthlySubscription(product) else {
                    call.reject("The subscription is unavailable in this App Store."); return
                }
                call.resolve(["price": product.displayPrice])
            } catch { call.reject("Could not load App Store pricing.") }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let id = call.getString("productId"),
                  let account = UUID(uuidString: call.getString("accountId") ?? "") else {
                call.reject("Sign in before subscribing."); return
            }
            do {
                guard AppStore.canMakePayments,
                      let product = try await Product.products(for: [id]).first,
                      isMonthlySubscription(product) else { call.reject("Subscription unavailable."); return }
                switch try await product.purchase(options: [.appAccountToken(account)]) {
                case .success(.verified(let transaction)):
                    call.resolve(["status": "purchased", "transactionId": String(transaction.id)])
                case .success(.unverified):
                    call.reject("Apple could not verify the purchase.")
                case .pending:
                    call.resolve(["status": "pending"])
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                @unknown default:
                    call.reject("Unknown purchase result.")
                }
            } catch { call.reject("The App Store could not complete the purchase.") }
        }
    }

    private func isMonthlySubscription(_ product: Product) -> Bool {
        guard let period = product.subscription?.subscriptionPeriod else { return false }
        return product.type == .autoRenewable && period.unit == .month && period.value == 1
    }

    @objc func transactions(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let id = call.getString("productId") else { call.reject("Missing product."); return }
            do {
                if call.getBool("restore") == true { try await AppStore.sync() }
                var ids = Set<String>()
                for await result in Transaction.currentEntitlements {
                    if case .verified(let transaction) = result, transaction.productID == id {
                        ids.insert(String(transaction.id))
                    }
                }
                for await result in Transaction.unfinished {
                    if case .verified(let transaction) = result, transaction.productID == id {
                        ids.insert(String(transaction.id))
                    }
                }
                call.resolve(["ids": Array(ids)])
            } catch { call.reject("Could not restore purchases from the App Store.") }
        }
    }

    @objc func finish(_ call: CAPPluginCall) {
        Task { @MainActor in
            let id = call.getString("transactionId")
            for await result in Transaction.unfinished {
                if case .verified(let transaction) = result, String(transaction.id) == id {
                    await transaction.finish()
                    break
                }
            }
            call.resolve()
        }
    }

    @objc func manage(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else {
                call.reject("App Store subscription settings are unavailable."); return
            }
            do { try await AppStore.showManageSubscriptions(in: scene); call.resolve() }
            catch { call.reject("Could not open App Store subscriptions.") }
        }
    }
}
