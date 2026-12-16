package expo.modules.growgooglepay

import android.content.Context
import android.view.ViewGroup
import com.google.android.gms.wallet.button.ButtonConstants
import com.google.android.gms.wallet.button.ButtonOptions
import com.google.android.gms.wallet.button.PayButton
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

// Google's own Google Pay button (PayButton from Google Play services), the
// native counterpart of the button Grow's web SDK draws with
// paymentsClient.createButton({ buttonColor: "black", buttonType: "short" }).
// Google renders it; we only pass the options and forward taps.
class GrowGooglePayButtonView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true

  private val onPress by EventDispatcher()
  private var allowedPaymentMethods: String? = null
  private var radiusDp = 10
  private var button: PayButton? = null

  fun setAllowedPaymentMethods(json: String) {
    if (json == allowedPaymentMethods) return
    allowedPaymentMethods = json
    rebuild()
  }

  fun setRadius(dp: Int) {
    if (dp == radiusDp) return
    radiusDp = dp
    rebuild()
  }

  private fun rebuild() {
    val methods = allowedPaymentMethods ?: return
    button?.let { removeView(it) }
    val payButton = PayButton(context)
    try {
      payButton.initialize(
        ButtonOptions.newBuilder()
          .setButtonTheme(ButtonConstants.ButtonTheme.DARK)
          .setButtonType(ButtonConstants.ButtonType.PLAIN)
          .setCornerRadius((radiusDp * resources.displayMetrics.density).toInt())
          .setAllowedPaymentMethods(methods)
          .build(),
      )
    } catch (e: Exception) {
      return
    }
    payButton.setOnClickListener { onPress(mapOf<String, Any>()) }
    addView(payButton, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    button = payButton
  }
}
