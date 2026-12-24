#!/usr/bin/env python3
"""Keep the sfrstays.co.uk calendar (availability.json) in step with the Bookings & Deposits Tracker.

Blocked nights on the website =
    every stay and owner block in the Bookings tab that is not cancelled
  + every block in the External_Calendars tab (Booking.com calendar import)
  + nights blocked by hand on the website that are in neither (kept in availability-sync.json).

Fail safe: if the tracker cannot be read, is malformed, is empty, the Booking.com import is stale,
or many nights would suddenly open, nothing is changed and the run fails so it shows in the
Actions tab. Only dates are written; no names, refs, prices or channels.

Usage:
  python3 scripts/sync_availability.py --tracker tracker.xlsx [--repo .] [--today YYYY-MM-DD] [--dry-run]
Exit codes: 0 = ok (changed or unchanged), 2 = refused, last good dates kept.
"""
import argparse
import datetime as dt
import json
import os
import sys
from zoneinfo import ZoneInfo

LONDON = ZoneInfo("Europe/London")
STATE_FILE = "availability-sync.json"
AVAIL_FILE = "availability.json"
MAX_SYNC_AGE_HOURS = 6
MAX_NIGHTS_OPENED = 6          # longest stay so far is 5 nights
MAX_RANGE_NIGHTS = 60
BOOKING_HEADERS = ["Booking Ref", "Status", "Channel", "Check-in", "Check-out"]
EXTERNAL_HEADERS = ["Source", "UID", "Summary", "Start", "End", "Synced At"]


class Refused(Exception):
    pass


def iso_date(value, what):
    if value is None or value == "":
        return None
    if isinstance(value, dt.datetime):
        return value.date()
    if isinstance(value, dt.date):
        return value
    text = str(value).strip()
    for fmt in ("%Y-%m-%d", "%d %b %Y", "%d %B %Y", "%d/%m/%Y"):
        try:
            return dt.datetime.strptime(text[:len(text)] if fmt == "%Y-%m-%d" else text, fmt).date()
        except ValueError:
            pass
    try:
        return dt.date.fromisoformat(text[:10])
    except ValueError:
        raise Refused(f"unreadable date in {what}")


def stamp(value):
    if isinstance(value, dt.datetime):
        return value.replace(tzinfo=LONDON) if value.tzinfo is None else value
    if value in (None, ""):
        return None
    text = str(value).strip().replace("T", " ")
    try:
        parsed = dt.datetime.fromisoformat(text)
    except ValueError:
        return None
    return parsed.replace(tzinfo=LONDON) if parsed.tzinfo is None else parsed


def nights_between(start, end, what):
    if end <= start:
        raise Refused(f"check-out is not after check-in in {what}")
    count = (end - start).days
    if count > MAX_RANGE_NIGHTS:
        raise Refused(f"a stay or block longer than {MAX_RANGE_NIGHTS} nights in {what}")
    return [(start + dt.timedelta(days=i)).isoformat() for i in range(count)]


def header_index(row, needed, tab):
    names = [str(h or "").strip() for h in row]
    missing = [h for h in needed if h not in names]
    if missing:
        raise Refused(f"{tab} tab is missing columns: {', '.join(missing)}")
    return {h: names.index(h) for h in needed}


def read_tracker(path, now):
    try:
        import openpyxl
        wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    except Exception as err:  # unreadable or not a workbook
        raise Refused(f"tracker could not be opened ({type(err).__name__})")
    for tab in ("Bookings", "External_Calendars"):
        if tab not in wb.sheetnames:
            raise Refused(f"{tab} tab is missing")

    rows = list(wb["Bookings"].iter_rows(values_only=True))
    if not rows:
        raise Refused("Bookings tab is empty")
    col = header_index(rows[0], BOOKING_HEADERS, "Bookings")
    booking_nights, active = set(), 0
    for row in rows[1:]:
        ref = str(row[col["Booking Ref"]] or "").strip()
        if not ref:
            continue
        status = str(row[col["Status"]] or "").strip().lower()
        if "example" in ref.lower():
            continue
        if status.startswith("cancel"):
            continue
        start = iso_date(row[col["Check-in"]], "Bookings")
        end = iso_date(row[col["Check-out"]], "Bookings")
        if not start or not end:
            raise Refused("a booking has no check-in or check-out date")
        active += 1
        booking_nights.update(nights_between(start, end, "Bookings"))
    if active == 0:
        raise Refused("Bookings tab has no active bookings")

    rows = list(wb["External_Calendars"].iter_rows(values_only=True))
    if not rows:
        raise Refused("External_Calendars tab is empty")
    col = header_index(rows[0], EXTERNAL_HEADERS, "External_Calendars")
    external_nights, blocks, synced = set(), 0, []
    for row in rows[1:]:
        if not any(v not in (None, "") for v in row[:6]):
            continue
        start = iso_date(row[col["Start"]], "External_Calendars")
        end = iso_date(row[col["End"]], "External_Calendars")
        if not start:
            raise Refused("a calendar block has no start date")
        if not end:
            end = start + dt.timedelta(days=1)
        blocks += 1
        external_nights.update(nights_between(start, end, "External_Calendars"))
        s = stamp(row[col["Synced At"]])
        if s:
            synced.append(s)
    if blocks == 0:
        raise Refused("External_Calendars tab has no blocks")
    if not synced:
        raise Refused("External_Calendars has no sync time")
    age = now - max(synced)
    if age > dt.timedelta(hours=MAX_SYNC_AGE_HOURS):
        raise Refused(f"Booking.com calendar import is stale (last sync {max(synced).astimezone(LONDON):%d %b %H:%M} UK)")
    return booking_nights, external_nights, active, blocks


def load_json(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def valid_list(value, what):
    if not isinstance(value, list):
        raise Refused(f"{what} is not a list")
    out = set()
    for item in value:
        if not isinstance(item, str):
            raise Refused(f"{what} has a non-text entry")
        try:
            dt.date.fromisoformat(item)
        except ValueError:
            raise Refused(f"{what} has an invalid date")
        out.add(item)
    return out


def dump_avail(data):
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tracker", required=True)
    ap.add_argument("--repo", default=".")
    ap.add_argument("--today")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    now = dt.datetime.now(LONDON)
    today = dt.date.fromisoformat(args.today) if args.today else now.date()
    avail_path = os.path.join(args.repo, AVAIL_FILE)
    state_path = os.path.join(args.repo, STATE_FILE)

    try:
        try:
            avail = load_json(avail_path)
            current = valid_list(avail.get("booked"), "availability.json booked")
        except (OSError, ValueError):
            raise Refused("availability.json could not be read")

        state = None
        if os.path.exists(state_path):
            try:
                state = load_json(state_path)
            except ValueError:
                raise Refused(f"{STATE_FILE} could not be read")

        booking_nights, external_nights, active, blocks = read_tracker(args.tracker, now)
        sources = booking_nights | external_nights

        if state is None:
            # First run: any night blocked on the website that no source explains was blocked by hand.
            manual = current - sources
            hand_added, hand_removed = set(), set()
        else:
            manual = valid_list(state.get("manual", []), f"{STATE_FILE} manual")
            last = valid_list(state.get("generated", []), f"{STATE_FILE} generated")
            hand_added = current - last
            hand_removed = last - current
            manual |= hand_added - sources          # newly blocked by hand on the website
            manual -= hand_removed                  # reopened by hand on the website
            manual -= hand_removed & sources        # (no effect: sources keep it blocked)

        # A hand-blocked night that a booking or block now covers is tracked by that source from now on,
        # so it can reopen if that booking or block is later cancelled or removed.
        manual -= sources

        desired = sources | manual
        # Keep past nights exactly as the website has them; only today onwards is managed.
        today_iso = today.isoformat()
        desired = {n for n in desired if n >= today_iso} | {n for n in current if n < today_iso}

        opened = {n for n in current - desired if n >= today_iso}
        if len(opened) > MAX_NIGHTS_OPENED:
            raise Refused(f"{len(opened)} nights would suddenly open ({', '.join(sorted(opened))}); kept the last good dates")
    except Refused as err:
        print(f"REFUSED: {err}. availability.json left unchanged.")
        summary(os.environ.get("GITHUB_STEP_SUMMARY"), f"Website calendar NOT updated: {err}. Last good dates kept.")
        return 2

    new_booked = sorted(desired)
    changed = new_booked != avail.get("booked")
    added = sorted(set(new_booked) - current)
    removed = sorted(current - set(new_booked))
    manual_keep = sorted(n for n in manual if n >= today_iso or n in current)
    new_state = {
        "_help": "Used by scripts/sync_availability.py. 'manual' lists nights blocked by hand on the website that are not a booking or a Booking.com block. Dates only.",
        "manual": manual_keep,
        "generated": new_booked,
    }
    state_changed = state != new_state

    print(f"active bookings: {active}, calendar blocks: {blocks}")
    print(f"manual website blocks: {', '.join(manual_keep) or 'none'}")
    if hand_added:
        print(f"hand edits found (added): {', '.join(sorted(hand_added))}")
    if hand_removed:
        print(f"hand edits found (removed): {', '.join(sorted(hand_removed))}")
    print(f"nights to block: {', '.join(added) or 'none'}")
    print(f"nights to open: {', '.join(removed) or 'none'}")

    if not args.dry_run:
        if changed:
            avail["booked"] = new_booked
            avail["updated"] = today_iso
            with open(avail_path, "w", encoding="utf-8") as fh:
                fh.write(dump_avail(avail))
        if state_changed:
            with open(state_path, "w", encoding="utf-8") as fh:
                fh.write(json.dumps(new_state, indent=2, ensure_ascii=False) + "\n")
    print("CHANGED" if changed else "UNCHANGED")
    summary(os.environ.get("GITHUB_STEP_SUMMARY"),
            ("Website calendar updated. Blocked: " + (", ".join(added) or "none") + ". Opened: " + (", ".join(removed) or "none"))
            if changed else "Website calendar already up to date.")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as fh:
            fh.write(f"changed={'true' if changed else 'false'}\n")
            fh.write(f"added={','.join(added)}\n")
            fh.write(f"removed={','.join(removed)}\n")
    return 0


def summary(path, text):
    if path:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(text + "\n")


if __name__ == "__main__":
    sys.exit(main())
