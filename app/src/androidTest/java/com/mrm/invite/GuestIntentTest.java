package com.mrm.invite;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import android.content.Context;
import android.content.Intent;
import android.provider.CalendarContract;
import android.util.Log;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

/** The buttons under a received card: what is handed to the phone's own apps. */
@RunWith(AndroidJUnit4.class)
public class GuestIntentTest {
    private static void report(String name, Intent intent) {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        Log.i("ShrinkerTest", name + " opens with: " + intent.resolveActivity(app.getPackageManager()));
    }

    @Test
    public void buildsCalendarMapAndReply() {
        Intent calendar = MainActivity.guestIntent("calendar", "Pearl Marquee", "Barat", 1_900_000_000_000L);
        assertEquals(Intent.ACTION_INSERT, calendar.getAction());
        assertEquals(1_900_000_000_000L, calendar.getLongExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, 0));
        assertEquals("Barat", calendar.getStringExtra(CalendarContract.Events.TITLE));
        assertEquals("Pearl Marquee", calendar.getStringExtra(CalendarContract.Events.EVENT_LOCATION));
        report("calendar", calendar);

        Intent map = MainActivity.guestIntent("map", "Mall Road & Canal, Lahore", "x", 0);
        assertEquals("geo:0,0?q=Mall%20Road%20%26%20Canal%2C%20Lahore", map.getDataString());
        report("map", map);
        assertEquals("https://maps.example/a", MainActivity.guestIntent("map", "HTTPS://maps.example/a", "x", 0).getDataString());

        Intent reply = MainActivity.guestIntent("rsvp", "923001234567", "Yes & thanks", 0);
        assertNotNull(reply);
        assertEquals("https://wa.me/923001234567?text=Yes%20%26%20thanks", reply.getDataString());
        report("reply", reply);
    }

    /** Really starts the calendar and notes which app came to the front. */
    @Test
    public void calendarOpensOnTheDevice() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        // from the app's own screen, as when the button is tapped
        android.app.Activity screen = InstrumentationRegistry.getInstrumentation().startActivitySync(
                new Intent(app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        Thread.sleep(3000);
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> screen.startActivity(
                MainActivity.guestIntent("calendar", "Pearl Marquee", "Barat", 1_900_000_000_000L)));
        Thread.sleep(6000);
        String front = "";
        try (java.io.BufferedReader lines = new java.io.BufferedReader(new java.io.InputStreamReader(
                new android.os.ParcelFileDescriptor.AutoCloseInputStream(InstrumentationRegistry.getInstrumentation()
                        .getUiAutomation().executeShellCommand("dumpsys activity activities"))))) {
            for (String line; (line = lines.readLine()) != null; )
                if (line.contains("topResumedActivity")) front = line.trim();
        }
        Log.i("ShrinkerTest", "in front after the calendar button: " + front);
    }

    @Test
    public void severalPickedPhotosAllArrive() {
        android.content.ClipData clip = android.content.ClipData.newRawUri("", android.net.Uri.parse("content://a/1"));
        clip.addItem(new android.content.ClipData.Item(android.net.Uri.parse("content://a/2")));
        Intent data = new Intent();
        data.setClipData(clip);
        assertEquals(2, MainActivity.pickedFiles(android.app.Activity.RESULT_OK, data).length);
        Intent one = new Intent().setData(android.net.Uri.parse("content://a/3"));
        assertEquals(1, MainActivity.pickedFiles(android.app.Activity.RESULT_OK, one).length);
    }

    @Test
    public void refusesBadValues() {
        assertNull(MainActivity.guestIntent("rsvp", "123;rm", "x", 0));
        assertNull(MainActivity.guestIntent("other", "intent://x", "x", 0));
        assertEquals("geo", MainActivity.guestIntent("map", "intent://x", "x", 0).getData().getScheme());
    }
}
