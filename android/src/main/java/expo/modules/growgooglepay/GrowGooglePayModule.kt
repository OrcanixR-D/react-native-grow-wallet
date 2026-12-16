package expo.modules.growgooglepay

import android.app.Activity
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.wallet.AutoResolveHelper
import com.google.android.gms.wallet.IsReadyToPayRequest
import com.google.android.gms.wallet.PaymentData
import com.google.android.gms.wallet.PaymentDataRequest
import com.google.android.gms.wallet.PaymentsClient
import com.google.android.gms.wallet.Wallet
import com.google.android.gms.wallet.WalletConstants
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Thin bridge to the Google Pay API for Android. The request JSON is the same
// PaymentDataRequest that Grow's web SDK builds; the result is Google's
// PaymentData JSON, which the JS side sends to Grow's chargePaymentToken.
class GrowGooglePayModule : Module() {
  private var pending: Promise? = null

  private fun client(activity: Activity, environment: String): PaymentsClient {
    val env = if (environment.uppercase() == "PRODUCTION") {
      WalletConstants.ENVIRONMENT_PRODUCTION
    } else {
      WalletConstants.ENVIRONMENT_TEST
    }
    return Wallet.getPaymentsClient(activity, Wallet.WalletOptions.Builder().setEnvironment(env).build())
  }

  override fun definition() = ModuleDefinition {
    Name("GrowGooglePay")

    // Google's official Google Pay button.
    View(GrowGooglePayButtonView::class) {
      Events("onPress")
      Prop("allowedPaymentMethods") { view: GrowGooglePayButtonView, json: String ->
        view.setAllowedPaymentMethods(json)
      }
      Prop("radius") { view: GrowGooglePayButtonView, radius: Int ->
        view.setRadius(radius)
      }
    }

    // true when Google Pay can be shown on this device (Play services, a
    // supported card network or one can be added).
    AsyncFunction("isReadyToPay") { environment: String, requestJson: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      try {
        client(activity, environment)
          .isReadyToPay(IsReadyToPayRequest.fromJson(requestJson))
          .addOnCompleteListener { task ->
            try {
              promise.resolve(task.getResult(ApiException::class.java) == true)
            } catch (e: Exception) {
              promise.resolve(false)
            }
          }
      } catch (e: Exception) {
        promise.resolve(false)
      }
    }.runOnQueue(Queues.MAIN)

    // Opens the Google Pay sheet. Resolves with the PaymentData JSON; rejects
    // with code CANCELED when the user closes the sheet.
    AsyncFunction("loadPaymentData") { environment: String, requestJson: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("E_NO_ACTIVITY", "No current activity", null)
        return@AsyncFunction
      }
      if (pending != null) {
        promise.reject("E_BUSY", "Google Pay is already open", null)
        return@AsyncFunction
      }
      try {
        val task = client(activity, environment).loadPaymentData(PaymentDataRequest.fromJson(requestJson))
        pending = promise
        AutoResolveHelper.resolveTask(task, activity, REQUEST_CODE)
      } catch (e: Exception) {
        pending = null
        promise.reject("E_GOOGLE_PAY", e.message ?: "Google Pay request failed", e)
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CODE) return@OnActivityResult
      val promise = pending ?: return@OnActivityResult
      pending = null
      when (payload.resultCode) {
        Activity.RESULT_OK -> {
          val data = payload.data?.let { PaymentData.getFromIntent(it) }
          if (data == null) {
            promise.reject("E_NO_DATA", "Google Pay returned no payment data", null)
          } else {
            promise.resolve(data.toJson())
          }
        }
        Activity.RESULT_CANCELED -> promise.reject("CANCELED", "The user closed Google Pay", null)
        AutoResolveHelper.RESULT_ERROR -> {
          val status = AutoResolveHelper.getStatusFromIntent(payload.data)
          promise.reject(
            "E_GOOGLE_PAY",
            "Google Pay error ${status?.statusCode ?: ""}: ${status?.statusMessage ?: "unknown"}",
            null,
          )
        }
        else -> promise.reject("E_GOOGLE_PAY", "Google Pay result ${payload.resultCode}", null)
      }
    }
  }

  companion object {
    private const val REQUEST_CODE = 0x6770 // "gp"
  }
}
