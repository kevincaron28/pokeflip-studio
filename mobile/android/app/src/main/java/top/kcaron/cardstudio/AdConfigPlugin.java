package top.kcaron.cardstudio;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Tells the page (native-ads.js) which AdMob banner unit this build uses. The value is set per build type in
 * app/build.gradle: Google's test unit in debug builds, Cardstead's unit only in release builds.
 */
@CapacitorPlugin(name = "AdConfig")
public class AdConfigPlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        JSObject config = new JSObject();
        config.put("bannerAdUnitId", getContext().getString(R.string.admob_banner_unit_id));
        call.resolve(config);
    }
}
