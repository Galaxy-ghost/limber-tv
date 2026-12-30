package app.limber.tv;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

public final class BootReceiver extends BroadcastReceiver {
    private static final String TAG = "LimberTV";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!BuildConfig.AUTOSTART || intent == null) {
            return;
        }
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            return;
        }
        Intent launch = new Intent(context, MainActivity.class);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        try {
            context.startActivity(launch);
        } catch (RuntimeException blocked) {
            // Android 10+ restricts background activity launches from BOOT_COMPLETED unless exempted.
            Log.w(TAG, "Start at boot blocked by system policy", blocked);
        }
    }
}
