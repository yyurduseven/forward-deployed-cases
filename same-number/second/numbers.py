"""A second, slow way to the same numbers. It shares nothing with the first one.

    python3 -I second/numbers.py --many <data folder> <file with one question per line>

Prints one line of JSON for each question. Slow on purpose: every question goes through the
whole tables again, and every part of a split is counted as a question of its own.
The words in brackets next to a rule are the heading in world/decisions.md that it comes from.
The -I is needed: Python has a module that is called numbers too, and must not find this one.
"""
import calendar, csv, json, math, re, sys
from datetime import date, datetime, timedelta
from fractions import Fraction
from pathlib import Path
from zoneinfo import ZoneInfo

KITCHEN = ZoneInfo('America/Boise')  # [Words that mean one thing: a day]
RECORDS_BEGIN = '2025-01-01'  # [Words that mean one thing: the records]
SHOPS, TYPES = ['barn', 'online'], ['bath', 'extra', 'feeder', 'house']  # [Words that mean one thing: a shop]
ALL, BY_SHOP, BY_MONTH = ['month', 'shop', 'type', 'product'], ['month', 'shop'], ['month']
MEASURES = {
    # splits (filters are the same, without month), decimals, who may see it if not everybody, what it builds on,
    # what it reads besides orders and payments, final how many days after the last day (None: the tenth of the next month)
    'orders': (ALL, 0, None, [], None, 14),
    'pieces': (ALL, 0, None, ['orders'], None, 14),
    'customers': (ALL, 0, None, ['orders'], None, 14),
    'new_customers': (BY_SHOP, 0, None, ['orders'], None, 14),
    'returned_orders': (BY_SHOP, 0, None, ['orders'], 'returns', 10),
    'return_rate': (BY_SHOP, 1, None, ['orders'], 'returns', 'the day after the window'),
    'on_time_rate': (BY_MONTH, 1, None, [], 'shipments', 14),
    'days_to_ship': (BY_MONTH, 1, None, [], 'shipments', 7),
    'net_sales': (ALL, 2, ['finance', 'sales', 'founder'], [], 'refunds', None),
    'refunded': (BY_SHOP, 2, ['finance', 'care'], [], 'refunds', None),
    'average_order': (BY_SHOP, 2, ['finance'], ['orders'], None, None),
    'margin': (ALL, 2, ['finance'], ['net_sales'], 'refunds', None),
    'margin_rate': (ALL, 1, ['finance'], ['margin', 'net_sales'], 'refunds', None)}
VERSIONS = {  # The day from which a version holds, and its rule. All other measures have only version 1.
    'orders': [('2025-01-01', {'test', 'canceled', 'unpaid', 'exchange'}),  # [1. Orders]
               ('2026-07-01', {'test', 'canceled', 'unpaid', 'exchange', 'staff'})],
    'return_rate': [('2025-01-01', 30), ('2026-01-01', 45)],  # [6. Return rate]
    'on_time_rate': [('2025-01-01', 'shipped'), ('2026-04-01', 'delivered')]}  # [7. On time] The grace is 0 days.
NEVER_SHIPPED = {'test', 'canceled', 'unpaid'}  # [7. On time, 8. Days to ship, and the cost in 12. Margin]
NEEDED_BY_ALL = {'orders', 'order_lines', 'payments', 'customers', 'products'}
HAPPENED = ('placed_at', 'canceled_at', 'at', 'received_at', 'shipped', 'delivered')  # the moments that a number depends on
NEVER_SOLD = {'test', 'canceled', 'unpaid', 'exchange'}  # [9. Net sales] Staff orders are in it, whatever Orders says.

# Days are texts like 2026-03-31, so that they can be compared as they are.
def add_days(day, number):
    return (date.fromisoformat(day) + timedelta(days=number)).isoformat()
def month_end(month):
    return f'{month}-{calendar.monthrange(int(month[:4]), int(month[5:]))[1]:02d}'
def moment(text):  # README.md: only the returns desk writes no zone. That is the clock on the wall.
    stamp = datetime.fromisoformat(text.strip().replace('Z', '+00:00'))
    return stamp if stamp.tzinfo else stamp.replace(tzinfo=KITCHEN)
def kitchen_day(text):  # [Words that mean one thing: a day] Whatever the table looks like.
    return moment(text).astimezone(KITCHEN).date().isoformat() if text else None
def whole_number(text):  # None if it is not a number. An empty field is not a number either.
    return int(text.replace(',', '')) if re.fullmatch(r'\s*-?([0-9]+|[0-9]{1,3}(,[0-9]{3})+)\s*', text or '') else None
def cents(text):  # The till writes dollar signs, and commas in thousands. None if it is not an amount.
    digits = r'([0-9]+|[0-9]{1,3}(,[0-9]{3})+)(\.[0-9]{1,2})?'
    return int(Fraction(re.sub(r'[$,\s]', '', text)) * 100) if re.fullmatch(rf'\s*(-?\$?|\$-){digits}\s*', text or '') else None
def works_on(row, day):  # README.md: `to` is the last day, empty if there is none.
    return row['from'] <= day and (not row['to'] or day <= row['to'])
def rule_on(measure, day):  # [when a definition changes] Version 1 holds for the last days of 2024 too. [the records]
    return [rule for start, rule in VERSIONS[measure] if start <= max(day, RECORDS_BEGIN)][-1]

class Tables:
    """What is in the folder, made clean once: only the last rows, days in the kitchen, whole cents."""
    def __init__(self, folder):
        def read(table):
            with open(Path(folder, f'{table}.csv'), encoding='utf-8-sig', newline='') as file:
                return list(csv.DictReader(file))
        export = json.loads(Path(folder, 'export.json').read_text('utf-8-sig'))
        self.today, self.missing, self.late = kitchen_day(export['takenAt']), list(export['missing']), []  # [today]
        def last_written(table, key, rows=None):  # README.md, "Rows that were written again"
            last = {}
            for row in sorted(rows or read(table), key=lambda row: moment(row['written_at'])):
                if moment(row['written_at']) <= moment(export['takenAt']):
                    last[row[key]] = row
                    continue
                # Written after the copy: not part of it, the older row counts. But if it tells of something that had
                # happened by then, and that no older row tells, then the table was not whole.
                old = last.get(row[key], {})
                if row.get('state') not in ('failed', 'void') and any(row.get(name) and row[name] != old.get(name)
                                                                      and moment(row[name]) <= moment(export['takenAt']) for name in HAPPENED):
                    last.setdefault(row[key], row)
                    self.late.append((table, row))
            return list(last.values())
        self.staff, self.costs, self.products = read('staff'), read('product_costs'), {row['sku']: row for row in read('products')}
        for product in self.products.values():
            product.update(type=product['type'].strip().lower(), pieces=whole_number(product['pieces']))
        for row in self.costs:
            row['cost'] = cents(row['cost'])
        self.orders = {row['order_id']: row for row in last_written('orders', 'order_id')}
        for order in self.orders.values():
            order.update(day=kitchen_day(order['placed_at']), lines=[], parcels=[], arrivals=[], paid=False)
        # A row whose order did not arrive says nothing: it cannot be known what kind of order that was.
        lines, customers = read('order_lines'), read('customers')
        for line in lines:
            if line['order_id'] in self.orders:
                price, discount, product = cents(line['unit_price']), cents(line['discount']), self.products.get(line['sku'], {})
                line.update(quantity=whole_number(line['quantity']), type=product.get('type'))
                line['goods'] = None if None in (line['quantity'], price, discount) else line['quantity'] * price - discount  # [goods]
                self.orders[line['order_id']]['lines'].append(line)
        payments, returns = last_written('payments', 'payment_id'), last_written('returns', 'return_id')
        refunds = last_written('refunds', 'refund_id')
        for payment in payments:
            if payment['order_id'] in self.orders and payment['state'] == 'ok':
                self.orders[payment['order_id']]['paid'] = True
        for back in returns:
            # [5. Orders that came back] It has to be here, and it must have been at the customer's.
            if back['order_id'] in self.orders and back['received_at'] and back['reason'] != 'undeliverable':
                self.orders[back['order_id']]['arrivals'].append(back['received_at'][:10])  # the clock on the wall
        parcels = [json.loads(line) for line in Path(folder, 'shipments.jsonl').read_text('utf-8-sig').split('\n') if line.strip()]
        parcels = last_written('shipments', 'parcel', parcels) if parcels else []
        for parcel in parcels:
            if parcel['order'] in self.orders and parcel['state'] != 'void':  # [7. On time] There is no such parcel.
                self.orders[parcel['order']]['parcels'].append({key: kitchen_day(parcel[key]) for key in ('shipped', 'delivered')})
        self.refunds = []
        for refund in refunds:
            if refund['order_id'] in self.orders and refund['state'] == 'paid':  # [9. Net sales, 10. Refunded]
                self.refunds.append({**refund, 'day': kitchen_day(refund['at']), 'order': self.orders[refund['order_id']]})
        self.find_people(customers)
        for order in self.orders.values():
            order['person'] = self.person_of.get(order['customer_id'])  # None for a walk-in. [a customer]
            order['kinds'] = self.kinds(order)
        self.find_holes({'orders': self.orders, 'order_lines': lines, 'payments': payments, 'customers': customers, 'returns': returns,
                         'products': self.products, 'product_costs': self.costs, 'shipments': parcels}, returns + refunds)

    def find_holes(self, rows, backs):
        """contract.md, "No": never a wrong number. What did not arrive whole counts as a missing day of its table,
        as if export.json had named it. A row that belongs to an order is missing on the day of the order."""
        def hole(table, *days):
            self.missing += [{'table': table, 'from': day, 'to': day} for day in days if day]
        sold = [order for order in self.orders.values() if not order['kinds'] & NEVER_SHIPPED]  # Nobody needs the lines of the others.
        proof = {  # A table without any row, although the other tables show that there must be some: every day is missing.
            'orders': rows['order_lines'] or rows['payments'], 'order_lines': self.orders, 'products': rows['order_lines'],
            'product_costs': rows['order_lines'], 'payments': [1 for order in self.orders.values() if not order['replaces']],
            'customers': [1 for order in self.orders.values() if order['customer_id']],
            'returns': [1 for order in self.orders.values() if order['replaces']],  # Somebody sent back a house. [exchange]
            'shipments': [1 for order in sold if order['promised_on'] and order['promised_on'] < self.today]}  # [7. On time]
        self.missing += [{'table': table, 'from': '0000-01-01', 'to': '9999-12-31'} for table in proof if proof[table] and not rows[table]]
        for order in sold:
            named = {row['line_no'] for row in backs if row['order_id'] == order['order_id'] and row['line_no']}
            if not order['lines'] or None in [line['goods'] for line in order['lines']] or named - {line['line_no'] for line in order['lines']}:
                hole('order_lines', order['day'])
            if cents(order['discount']) is None:
                hole('orders', order['day'])
            if any(line['type'] not in TYPES or self.products[line['sku']]['pieces'] is None for line in order['lines']):
                hole('products', order['day'])
            if any(line['quantity'] and self.cost(line['sku'], order['day']) is None for line in order['lines']):
                hole('product_costs', order['day'])
        for refund in self.refunds:
            if 'test' not in refund['order']['kinds'] and None in [cents(refund[name]) for name in ('goods', 'shipping', 'tax')]:
                hole('refunds', refund['day'])
        for table, row in self.late:  # Every day on which this row, or its order, can be counted.
            order = self.orders.get(row.get('order_id', row.get('order')))
            if order and 'test' in order['kinds']:  # Left out of everything.
                continue
            hole(table, row.get('promised_on'), *[kitchen_day(row[name]) for name in HAPPENED if name != 'canceled_at' and row.get(name)])
            if order:
                hole(table, order['day'], order['promised_on'], *order['arrivals'], *[parcel['shipped'] for parcel in order['parcels']],
                     *[refund['day'] for refund in self.refunds if refund['order'] is order])

    def find_people(self, customers):  # [Words that mean one thing: a customer]
        # Everybody starts alone, also an id on an order that has no row any more.
        ids = [row['customer_id'] for row in customers] + [row['same_as'] for row in customers]
        ids += [order['customer_id'] for order in self.orders.values()]
        self.person_of, pairs, by_email = {one: one for one in ids if one}, [], {}
        for row in customers:
            if row['same_as']:
                pairs.append((row['customer_id'], row['same_as']))
            email = row['email'].strip().lower()
            if email:
                pairs.append((row['customer_id'], by_email.setdefault(email, row['customer_id'])))
        for one, other in pairs:  # If A is B and B is C, then A is C: everybody in one group moves to the other.
            old, new = self.person_of[one], self.person_of[other]
            self.person_of = {one: new if person == old else person for one, person in self.person_of.items()}
        self.known_before = {self.person_of[row['customer_id']] for row in customers if row['since'] and row['since'] < RECORDS_BEGIN}
        self.on_staff = set()  # Pairs of a person and a staff_id. We know them by the email address.
        for row in self.staff:
            if row['email'].strip().lower() in by_email:
                self.on_staff.add((self.person_of[by_email[row['email'].strip().lower()]], row['staff_id']))

    def kinds(self, order):  # [Words that mean one thing: kinds of orders]
        staff = any((order['person'], row['staff_id']) in self.on_staff and works_on(row, order['day']) for row in self.staff)
        found = {
            'test': 'test' in [tag.strip().lower() for tag in order['tags'].split('|')], 'canceled': order['canceled_at'],
            'exchange': order['replaces'], 'unpaid': not order['paid'] and not order['replaces'], 'staff': staff}
        return {kind for kind in found if found[kind]}

    def cost(self, sku, day):  # [12. Margin] The one that was valid on the day of the order, for one box. None if there is none.
        valid = [row for row in self.costs if row['sku'] == sku and row['from'] <= day]
        return max(valid, key=lambda row: row['from'])['cost'] if valid else None

# What is asked for is a dict: first and last day, and shop, type and product as lists, or None for all of them.
# `money` is 'all', 'lines' (one type or product) or 'no product'. [Words that mean one thing: parts and the whole]
def in_days(day, asked):
    return asked['first'] <= day <= asked['last']
def in_shop(order, asked):  # [a shop] Where it was bought, also when it comes back over the other counter.
    return asked['shop'] is None or order['shop'] in asked['shop']
def fits(line, asked):  # Type and product have to be true on one and the same line.
    return (asked['type'] is None or line['type'] in asked['type']) and (asked['product'] is None or line['sku'] in asked['product'])
def has_line(order, asked):  # [1. Orders] At least one of its lines, with a quantity above zero.
    everything = asked['type'] is None and asked['product'] is None
    return everything or any(line['quantity'] > 0 and fits(line, asked) for line in order['lines'])
def counted(order):  # [What builds on a measure follows it] By the definition on the day the order was placed.
    return not order['kinds'] & rule_on('orders', order['day'])

# One loop for each measure. They return exact numbers, or None if there is nothing to count.
def orders(tables, asked):  # [1. Orders]
    return sum(1 for order in tables.orders.values()
               if counted(order) and in_days(order['day'], asked) and in_shop(order, asked) and has_line(order, asked))

def pieces(tables, asked):  # [2. Pieces]
    number = 0
    for order in tables.orders.values():
        if counted(order) and in_days(order['day'], asked) and in_shop(order, asked):
            number += sum(line['quantity'] * tables.products[line['sku']]['pieces'] for line in order['lines'] if fits(line, asked))
    return number

def customers(tables, asked):  # [3. Customers] Each of them once. Walk-ins are not in it.
    return len({order['person'] for order in tables.orders.values() if order['person'] and counted(order)
                and in_days(order['day'], asked) and in_shop(order, asked) and has_line(order, asked)})

def new_customers(tables, asked):  # [4. New customers] The very first order, in any shop, also before the records.
    first = {}
    for order in sorted(tables.orders.values(), key=lambda order: (moment(order['placed_at']), order['order_id'])):
        if counted(order) and order['person']:
            first.setdefault(order['person'], order)
    return sum(1 for person, order in first.items()
               if person not in tables.known_before and in_days(order['day'], asked) and in_shop(order, asked))

def returned_orders(tables, asked):  # [5. Orders that came back] Once, when the first piece arrives.
    return sum(1 for order in tables.orders.values()
               if counted(order) and order['arrivals'] and in_days(min(order['arrivals']), asked) and in_shop(order, asked))

def return_rate(tables, asked):  # [6. Return rate]
    in_time = []
    for order in tables.orders.values():
        if counted(order) and in_days(order['day'], asked) and in_shop(order, asked):
            last_day = add_days(order['day'], rule_on('return_rate', order['day']))
            if last_day < tables.today:  # Otherwise the window is not over yet.
                in_time.append(bool(order['arrivals']) and min(order['arrivals']) <= last_day)
    return Fraction(100 * sum(in_time), len(in_time)) if in_time else None

def on_time_rate(tables, asked):  # [7. On time] The promised day decides, and it has to be over.
    on_time = []
    for order in tables.orders.values():
        promised = order['promised_on']
        if promised and in_days(promised, asked) and promised < tables.today and not order['kinds'] & NEVER_SHIPPED:
            days = [parcel[rule_on('on_time_rate', promised)] for parcel in order['parcels']]
            on_time.append(bool(days) and all(day and day <= promised for day in days))  # Nobody has sent it: late.
    return Fraction(100 * sum(on_time), len(on_time)) if on_time else None

def days_to_ship(tables, asked):  # [8. Days to ship] The one in the middle, or halfway between two.
    waits = []
    for order in tables.orders.values():
        days = [parcel['shipped'] for parcel in order['parcels'] if parcel['shipped']]
        if days and in_days(min(days), asked) and not order['kinds'] & NEVER_SHIPPED:
            waits.append((date.fromisoformat(min(days)) - date.fromisoformat(order['day'])).days)
    waits.sort()
    return Fraction(waits[(len(waits) - 1) // 2] + waits[len(waits) // 2], 2) if waits else None

def goods_of(order, asked):  # [goods, and parts and the whole] The discount on the order belongs to no product.
    lines = 0 if asked['money'] == 'no product' else sum(line['goods'] for line in order['lines'] if fits(line, asked))
    return lines - (0 if asked['money'] == 'lines' else cents(order['discount']))

def net_sales(tables, asked):  # [9. Net sales] A refund counts on the day it was paid, even if the order was long ago.
    total = 0
    for order in tables.orders.values():
        if not order['kinds'] & NEVER_SOLD and in_days(order['day'], asked) and in_shop(order, asked):
            total += goods_of(order, asked)
    for refund in tables.refunds:
        order = refund['order']
        if not order['kinds'] & NEVER_SOLD and in_days(refund['day'], asked) and in_shop(order, asked):
            of_line = [line for line in order['lines'] if refund['line_no'] and line['line_no'] == refund['line_no']]
            # It is for a line, but nobody knows of which type or product. In all, the money is known all the same.
            need(asked['money'] == 'all' or not refund['line_no'] or (of_line and of_line[0]['type'] in TYPES), 'days_missing')
            if (asked['money'] != 'no product' and fits(of_line[0], asked)) if of_line else asked['money'] != 'lines':
                total -= cents(refund['goods'])
    return Fraction(total, 100)

def refunded(tables, asked):  # [10. Refunded] Canceled orders are in here, test orders are not.
    total = 0
    for refund in tables.refunds:
        if 'test' not in refund['order']['kinds'] and in_days(refund['day'], asked) and in_shop(refund['order'], asked):
            total += cents(refund['goods']) + cents(refund['shipping']) + cents(refund['tax'])
    return Fraction(total, 100)

def average_order(tables, asked):  # [11. Average order] Nothing is taken off for refunds.
    total = number = 0
    for order in tables.orders.values():
        if counted(order) and in_days(order['day'], asked) and in_shop(order, asked):
            total += goods_of(order, asked)
            number += 1
    return Fraction(total, 100 * number) if number else None

def margin(tables, asked):  # [12. Margin] The exchanges cost us something too. No cost is taken off for what comes back.
    cost = 0
    for order in tables.orders.values():
        if not order['kinds'] & NEVER_SHIPPED and in_days(order['day'], asked) and in_shop(order, asked):
            for line in order['lines']:
                if asked['money'] != 'no product' and fits(line, asked) and line['quantity']:
                    cost += line['quantity'] * tables.cost(line['sku'], order['day'])
    return net_sales(tables, asked) - Fraction(cost, 100)

def margin_rate(tables, asked):  # [13. Margin rate]
    net = net_sales(tables, asked)
    return 100 * margin(tables, asked) / net if net > 0 else None

def rounded(measure, value):  # [Words that mean one thing: rates] Once, at the very end. A half goes up.
    ten = 10 ** MEASURES[measure][1]
    whole = math.floor(value * ten + Fraction(1, 2))
    return whole // ten if whole % ten == 0 else whole / ten

class No(Exception):
    pass
def need(true, reason):
    if not true:
        raise No(reason)

def read_period(period):  # contract.md, "A question"
    need(isinstance(period, dict) and all(isinstance(value, str) for value in period.values()), 'bad_question')
    form = {('month',): '[0-9]{4}-(0[1-9]|1[0-2])', ('quarter',): '[0-9]{4}-Q[1-4]', ('year',): '[0-9]{4}',
            ('from', 'to'): '[0-9]{4}-(0[1-9]|1[0-2])-[0-9]{2}'}.get(tuple(sorted(period)))
    need(form and all(re.fullmatch(form, value) for value in period.values()), 'bad_question')
    if 'month' in period:
        return period['month'] + '-01', month_end(period['month'])
    if 'quarter' in period:
        year, last = period['quarter'][:4], 3 * int(period['quarter'][6])
        return f'{year}-{last - 2:02d}-01', month_end(f'{year}-{last:02d}')
    if 'year' in period:
        return period['year'] + '-01-01', period['year'] + '-12-31'
    need(all(day[:7] + '-01' <= day <= month_end(day[:7]) for day in period.values()), 'bad_question')
    need(period['from'] <= period['to'], 'bad_question')
    return period['from'], period['to']

def read_question(line):
    try:
        question = json.loads(line)
    except (ValueError, RecursionError):
        raise No('bad_question')
    need(isinstance(question, dict) and {'measure', 'period', 'who'} <= set(question), 'bad_question')
    need(set(question) <= {'measure', 'period', 'split', 'filter', 'said', 'who'}, 'bad_question')
    who, chosen = question['who'], question.get('filter', {})
    need(isinstance(who, dict) and set(who) == {'kind', 'name', 'role'} and isinstance(chosen, dict), 'bad_question')
    lists = {key: [value] if isinstance(value, str) else value for key, value in chosen.items()}
    need(all(isinstance(values, list) and values for values in lists.values()), 'bad_question')
    texts = [question['measure'], question.get('split', ''), question.get('said', ''), *who.values(), *sum(lists.values(), [])]
    need(all(isinstance(text, str) for text in texts), 'bad_question')
    chosen = {key: sorted(set(lists[key])) for key in lists}
    return question['measure'], *read_period(question['period']), question.get('split'), chosen, who

def roles_of(tables, who):  # [Who may see what] The roles of today. An agent has two: its own, and that of its person.
    working = [row for row in tables.staff if works_on(row, tables.today)]
    for row in working:
        if (row['kind'], row['name'], row['role']) == (who['kind'], who['name'], who['role']):
            if row['kind'] == 'person':
                return [row['role']]
            for person in working:  # If the person has left, the agent gets nothing.
                if person['kind'] == 'person' and person['staff_id'] == row['works_for']:
                    return [row['role'], person['role']]
    raise No('who_are_you')

def months_of(tables, asked):  # [parts and the whole] A month that has not begun is not a part.
    months = [f'{year}-{month:02d}' for year in range(int(asked['first'][:4]), int(asked['last'][:4]) + 1) for month in range(1, 13)]
    return [month for month in months if asked['first'][:7] <= month <= asked['last'][:7] and month + '-01' <= tables.today]

def check_five(tables, measure, asked, split):  # [Who may see what: money outside finance]
    one_shop = split == 'shop' or (asked['shop'] is not None and len(asked['shop']) == 1)
    for month in months_of(tables, asked):
        for shop in SHOPS if one_shop else [None]:  # Each of the two shops, also the one that nobody asked about.
            here = {**asked, 'first': month + '-01', 'last': month_end(month), 'shop': [shop] if shop else None}
            got_money = {refund['order_id'] for refund in tables.refunds if 'test' not in refund['order']['kinds']
                         and in_days(refund['day'], here) and in_shop(refund['order'], here)}
            need((orders(tables, here) if measure == 'net_sales' else len(got_money)) >= 5, 'too_small')

def final_on(measure, last):  # [Final, and the last sentence of each measure]
    days = MEASURES[measure][5]
    if days is None:  # That is when Martin closes the books.
        return add_days(month_end(last[:7]), 10)
    return add_days(last, rule_on('return_rate', last) + 1 if measure == 'return_rate' else days)

def definitions(measure, first, last):  # Each version that was in force on at least one day of the period, up to today.
    names = []
    for name in [measure] + MEASURES[measure][3]:
        starts = [start for start, _ in VERSIONS.get(name, [(RECORDS_BEGIN, None)])]
        for number, (start, following) in enumerate(zip(starts, starts[1:] + ['9999-12-31']), 1):
            if start <= last and first < following:
                names.append(f'{name}@{number}')
    return sorted(names)

def parts_of(tables, measure, asked, split):  # contract.md, `parts`: every part that we know of, also when it is zero.
    if split == 'month':
        return [(month, {**asked, 'first': max(asked['first'], month + '-01'), 'last': min(asked['last'], month_end(month))})
                for month in months_of(tables, asked)]
    if split == 'shop':
        return [(shop, {**asked, 'shop': [shop]}) for shop in asked['shop'] or SHOPS]
    known = {row['sku']: row['type'] for row in tables.products.values() if fits(row, asked)}
    if split == 'type':
        known = set(known.values()) if asked['product'] else asked['type'] or TYPES
    parts = [(name, {**asked, split: [name], 'money': 'lines'}) for name in sorted(known)]
    no_product = asked['money'] == 'all' and measure in ('net_sales', 'margin')  # Not in 13. Margin rate.
    return ([('(no product)', {**asked, 'money': 'no product'})] if no_product else []) + parts

def answer(tables, line):  # The reasons for a no come in the order of contract.md, "No".
    measure, first, last, split, chosen, who = read_question(line)
    roles = roles_of(tables, who)
    need(measure in MEASURES, 'unknown_measure')
    ways, _, may_see, _, reads, _ = MEASURES[measure]
    need(may_see is None or all(role in may_see for role in roles), 'not_for_you')
    outside = may_see is not None and set(roles) != {'finance'}  # An agent counts as finance only if both are.
    if outside:  # Never by type or by product. If nobody can do that, it is another no.
        need(not {'type', 'product'} & {split, *chosen} & set(ways), 'not_for_you')
    need({split, *chosen} <= {None, *ways} and 'month' not in chosen, 'not_that_way')
    known = {'shop': SHOPS, 'type': TYPES, 'product': tables.products}
    need(all(value in known[key] for key in chosen for value in chosen[key]), 'unknown_value')
    need(first >= RECORDS_BEGIN, 'before_records')
    need(first <= tables.today, 'not_yet')
    touched = {gap['table'] for gap in tables.missing if gap['from'] <= last and first <= gap['to']}
    need(not touched & (NEEDED_BY_ALL | {reads, 'product_costs' if measure in ('margin', 'margin_rate') else None}), 'days_missing')
    asked = {'first': first, 'last': last, 'shop': chosen.get('shop'), 'type': chosen.get('type'), 'product': chosen.get('product'),
             'money': 'lines' if 'type' in chosen or 'product' in chosen else 'all'}
    if outside:
        need(first.endswith('-01') and last == month_end(last[:7]), 'whole_months_only')
        check_five(tables, measure, asked, split)
    loop = globals()[measure]  # The loop has the name of the measure.
    value = loop(tables, asked)  # [parts and the whole] The whole is counted on its own, never added up from the parts.
    need(value is not None, 'nothing_to_count')
    result = {'measure': measure, 'value': rounded(measure, value)}
    if split is not None:
        parts = [(name, loop(tables, part)) for name, part in parts_of(tables, measure, asked, split)]
        result['parts'] = [{'part': name, 'value': None, 'no': 'nothing_to_count'} if number is None
                           else {'part': name, 'value': rounded(measure, number)} for name, number in parts]
        never = measure in ('customers', 'average_order') or MEASURES[measure][1] == 1
        result['addsUp'] = not never and not (measure == 'orders' and split in ('type', 'product'))
    result.update(definitions=definitions(measure, first, min(last, tables.today)), canChange=tables.today < final_on(measure, last))
    chosen = {key: chosen[key] for key in ('shop', 'type', 'product') if key in chosen}
    return {**result, 'finalOn': final_on(measure, last), 'period': {'from': first, 'to': last}, 'filter': chosen, 'split': split}

def main():
    tables = Tables(sys.argv[sys.argv.index('--many') + 1])
    lines = Path(sys.argv[sys.argv.index('--many') + 2]).read_text('utf-8').split('\n')
    for line in lines[:-1] if lines[-1] == '' else lines:
        try:
            result = answer(tables, line)
        except No as no:
            result = {'no': str(no)}
        except Exception as problem:  # This must never look like an answer, nor stop the others.
            result = {'crashed': f'{type(problem).__name__}: {problem}'}
        print(json.dumps(result, separators=(',', ':')), flush=True)

if __name__ == '__main__':
    main()
