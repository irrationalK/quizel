# Quizel – Neue Lehrkraft hinzufügen (mit Bild-Upload)

> **Einfacher:** Gib der Lehrkraft einen Einladungscode. Sie registriert sich dann selbst über
> „Registrieren“ auf der Anmeldeseite und ist nach dem Bestätigen der E-Mail freigeschaltet
> (Codes anlegen: siehe README, „Registrieren mit Einladungscode“). Bild-Upload danach wie in
> Schritt 2 erlauben. Die folgenden Schritte sind der Weg ohne Code.

## 1. Konto anlegen (Supabase-Dashboard)

1. Supabase-Projekt öffnen → **Authentication → Users**
2. **Add user → Create new user**
3. E-Mail-Adresse und ein Startpasswort eintragen
4. **„Auto Confirm User“ anhaken** (sonst muss die Lehrkraft erst ihre E-Mail bestätigen)
5. **Create user**

Das Passwort kann die Lehrkraft später selbst über „Passwort vergessen“ auf der Login-Seite ändern.

## 2. Freischalten als Lehrkraft + Bild-Upload erlauben

**SQL Editor** öffnen und Folgendes ausführen. Vorher die E-Mail-Adresse ersetzen:

```sql
insert into private.teachers (user_id, note, can_upload_images)
select id, email, true
from auth.users
where email = 'lehrkraft@example.org'
on conflict (user_id) do update set can_upload_images = true;
```

- Danach ist das Konto Lehrkraft **und** darf Bilder hochladen.
- Ist die Lehrkraft schon freigeschaltet, wird nur der Bild-Upload eingeschaltet.
- **Ohne Bild-Upload:** in der zweiten Zeile `true` durch `false` ersetzen und die letzte Zeile (`on conflict …`) weglassen.

## 3. Prüfen

```sql
select u.email, t.can_upload_images
from private.teachers t
join auth.users u on u.id = t.user_id;
```

Die neue Adresse muss mit `can_upload_images = true` in der Liste stehen.
Fehlt sie, war die E-Mail-Adresse im Befehl anders geschrieben als im Konto.

## Später ändern

**Bild-Upload wieder abschalten:**

```sql
update private.teachers set can_upload_images = false
where user_id = (select id from auth.users where email = 'lehrkraft@example.org');
```

**Bild-Upload für eine schon freigeschaltete Lehrkraft einschalten:**

```sql
update private.teachers set can_upload_images = true
where user_id = (select id from auth.users where email = 'lehrkraft@example.org');
```

**Freischaltung als Lehrkraft ganz entfernen:**

```sql
delete from private.teachers
where user_id = (select id from auth.users where email = 'lehrkraft@example.org');
```

Das Konto selbst bleibt danach bestehen, ist aber keine Lehrkraft mehr.
Ganz löschen kannst du es unter **Authentication → Users**.

## Gut zu wissen

- Nur Konten in der Liste `private.teachers` gelten als Lehrkraft. Selbst registrierte Konten
  sehen „Nicht freigeschaltet“ und können weder Quizze noch Spiele anlegen.
- Alle Lehrkräfte teilen sich den Bildspeicher des Free-Plans (**1 GB**).
  Den Verbrauch zeigt die Bibliothek unter „Speicher für Bilder“.
