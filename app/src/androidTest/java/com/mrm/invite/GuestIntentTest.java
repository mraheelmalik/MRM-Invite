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

    @Test
    public void refusesBadValues() {
        assertNull(MainActivity.guestIntent("rsvp", "123;rm", "x", 0));
        assertNull(MainActivity.guestIntent("other", "intent://x", "x", 0));
        assertEquals("geo", MainActivity.guestIntent("map", "intent://x", "x", 0).getData().getScheme());
    }
}
