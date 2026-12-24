package app.alondra;

import android.service.notification.NotificationListenerService;

/**
 * Android solo deja ver y controlar lo que suena en otra app (Spotify) a quien tiene «acceso a notificaciones».
 * Esta clase existe para pedir ese permiso: no lee, guarda ni envía ninguna notificación.
 */
public final class LinkService extends NotificationListenerService { }
