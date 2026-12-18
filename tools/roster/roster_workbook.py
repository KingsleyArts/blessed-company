"""The roster workbook art/roster/roster.xlsx is the source of truth for the 20 characters and the five basic class kits.

  python tools/roster/roster_workbook.py build [--force]   create the workbook from roster_seed.py + manifest.json (refuses to overwrite without --force)
  python tools/roster/roster_workbook.py check             validate the workbook; write nothing
  python tools/roster/roster_workbook.py import            validate, then rewrite the data/*.csv rows the workbook owns, all files or none
  python tools/roster/roster_workbook.py assets            refresh the Asset Registry sheet from the files on disk (nothing else changes)
  python tools/roster/roster_workbook.py upgrade           add sheets and columns a newer layout needs to an existing workbook (nothing else changes)

Import is atomic and repeatable: every output is computed and validated in memory, written to <file>.tmp, and only then
moved into place; running it twice gives byte-identical files. Rows the workbook does not own (the shipped heroes, enemies)
are kept as they are. Afterwards run `npm run data` (or any npm script, which runs it first).
"""
import csv, io, json, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BOOK = os.path.join(ROOT, 'art', 'roster', 'roster.xlsx')
DATA = os.path.join(ROOT, 'data')
MAN = os.path.join(ROOT, 'art', 'roster', 'manifest.json')

GENDERS = ['Female', 'Male']
YESNO = ['Yes', 'No']
ROLES = ['Tank', 'Healer', 'MeleeDPS', 'RangedDPS', 'Support']
TRIGGERS = ['FightStart', 'EveryNthAttack', 'OnHitTaken', 'OnceBelowHealth', 'WhileBelowHealth', 'AllyBelowHealth', 'OnKill',
            'OnAbilityCast', 'OnAllyFall', 'OnHealGiven', 'Periodic', 'Aura']
EFFECT_TYPES = ['Damage', 'Heal', 'Shield', 'ApplyModifier', 'ReduceCooldown', 'Slow', 'Leap']
TARGETS = ['Self', 'SelfIfEnemyInRange', 'AllAllies', 'AllEnemies', 'CurrentTarget', 'AttackTarget', 'TriggerUnit', 'LowestAlly',
           'WeakestEnemy', 'ClosestEnemy', 'AreaAroundSelf', 'AreaAroundTarget', 'AdjacentAllies', 'SelfIfNoEnemyAdjacent', 'SelfIfNoAllyAdjacent',
           'AllAlliesIfOneLow', 'LeapTarget']
ENEMIES = ['Grunt', 'Brute', 'Archer', 'Shaman']
REWARDS = ['gold', 'essence', 'gear']
# Progression keys the game reads (src/core/progression.ts). Value is a number unless noted.
PROGRESSION_KEYS = ['StartingPartySlots', 'MaxPartySlots', 'FourthSlotFloor', 'PermitCostStandard', 'PermitCostDirect', 'OfferSize',
                    'TutorialPermits', 'RenownPerRoom', 'RenownPerElite', 'RenownPerFloor', 'RenownNewBestFloor', 'RenownPerBoss',
                    'RenownPerVictory', 'RenownBase', 'RenownStep', 'TutorialParty', 'TutorialEnemyMult']
PROGRESSION_TEXT = {'TutorialParty'}
STATS = ['', 'Damage', 'AttackSpeed', 'Health', 'DefensePct', 'HealthRegen', 'CooldownReduction', 'CritChance', 'CritFactor', 'Range',
         'HealPower', 'DamageTakenReduction', 'Lifesteal']
ASSET_KINDS = ['design sheet', 'idle sprite', 'KO sprite', 'portrait', 'face', 'VFX']
ASSET_STATUS = ['Approved', 'Installed', 'Missing']

TRIGGER_DOC = {
    'FightStart': 'When a fight starts (after placement). TriggerValue unused.',
    'EveryNthAttack': 'Every Nth basic attack that lands on an enemy (TriggerValue = N).',
    'OnHitTaken': 'When an enemy damages this hero. TriggerUnit = the attacker (a Damage effect needs it within reach).',
    'OnceBelowHealth': 'Once per fight, when this hero drops below TriggerValue of max health.',
    'WhileBelowHealth': 'Kept applied while below TriggerValue of max health (give its effects a short Duration, e.g. 1 s; they refresh, never stack).',
    'AllyBelowHealth': 'When another hero drops below TriggerValue of max health. TriggerUnit = that ally.',
    'OnKill': 'When this hero lands the killing blow.',
    'OnAbilityCast': 'When this hero casts its active ability.',
    'OnAllyFall': 'When another hero falls. Use InternalCooldown 999 for once per fight.',
    'OnHealGiven': 'When this hero heals an ally. TriggerUnit = the healed ally.',
    'Periodic': 'Every TriggerValue seconds of fight time.',
    'Aura': 'Kept applied while its first effect finds a target, checked every TriggerValue seconds (0.25 when 0). Positional passives: give the effects a short Duration (0.5 s) so they lapse soon after the condition ends.',
}
EFFECT_DOC = {
    'Damage': 'Value x the hero\'s Damage to each target.',
    'Heal': 'Value x base heal 8 to each target.',
    'Shield': 'A shield worth Value x the target\'s max health that soaks damage for Duration seconds (does not stack with a bigger one).',
    'ApplyModifier': 'Stat +Value as a fraction (0.2 = +20%, negative lowers it) for Duration seconds; a new cast replaces the same source\'s buff on that stat. DamageTakenReduction and Lifesteal are flat fractions.',
    'ReduceCooldown': 'Brings the hero\'s active ability Value seconds closer (99 = ready now).',
    'Slow': 'The targets move and attack Value slower (0.3 = 30%) for Duration seconds (half on a boss; the stronger slow is kept).',
    'Leap': 'The hero steps at once to a free hex beside the first target and makes it her attack target (use with LeapTarget; later rows can use AttackTarget).',
}
TARGET_DOC = {
    'Self': 'The hero.', 'SelfIfEnemyInRange': 'The hero, only with an enemy in reach (otherwise the cast waits).',
    'AllAllies': 'Every living hero.', 'AllEnemies': 'Every living enemy.', 'CurrentTarget': 'The unit an attack or cast was aimed at.',
    'AttackTarget': 'The enemy the hero is attacking.', 'TriggerUnit': 'The unit that set off the trigger (see Triggers).',
    'LowestAlly': 'The living hero with the lowest health share.', 'WeakestEnemy': 'The enemy in reach with the least health.',
    'ClosestEnemy': 'The closest enemy in reach.', 'AreaAroundSelf': 'Enemies within Duration units of the hero (one hex ring in hex mode).',
    'AreaAroundTarget': 'The attack target and enemies within Duration units of it (one hex ring in hex mode).',
    'AdjacentAllies': 'Every other hero standing next to the hero (one hex).',
    'SelfIfNoEnemyAdjacent': 'The hero, only while no enemy stands next to them.',
    'SelfIfNoAllyAdjacent': 'The hero, only while no other hero stands next to them.',
    'AllAlliesIfOneLow': 'Every living hero, only once one is below Duration of max health (0.7 when 0); otherwise the cast waits.',
    'LeapTarget': 'The weakest enemy within Duration hexes (2 when 0) that has a free hex beside it.',
}

EFX = ['Type', 'Target', 'Stat', 'Value', 'Duration']
def efx_cols(n): return [f'Effect{n}{k}' for k in EFX]

SHEETS = {
    'Roster': ['Id', 'Name', 'Gender', 'Class', 'Starter', 'PersonalPassive', 'Age', 'Personality', 'DesignSheet', 'Notes'],
    'Basic Classes': ['Class', 'DisplayName', 'RoleTag', 'BaseHP', 'BaseDamage', 'BaseAttackPerSec', 'BaseDefensePct',
                      'MoveSpeed', 'AttackRange', 'PreferredDistMin', 'PreferredDistMax', 'RetreatDistance', 'SmiteThreshold', 'HexReach',
                      'AutoCastTime', 'AutoWindup', 'Projectile', 'BasicAttack', 'ActiveAbility', 'ClassPassive', 'AllowedStats', 'AllowedTargetTypes', 'Notes'],
    'Basic Attacks': ['Id', 'Class', 'Name', 'Text'] + efx_cols(1) + ['Notes'],
    'Active Abilities': ['Id', 'Class', 'Name', 'Text', 'Cooldown', 'AllowedTriggerModes'] + efx_cols(1) + efx_cols(2) + ['Notes'],
    'Class Passives': ['Id', 'Owner', 'Name', 'Text', 'Trigger', 'TriggerValue', 'InternalCooldown'] + efx_cols(1) + efx_cols(2) + ['Notes'],
    'Personal Passives': ['Id', 'Owner', 'Name', 'Text', 'Trigger', 'TriggerValue', 'InternalCooldown'] + efx_cols(1) + efx_cols(2) + ['Notes'],
    'Recruitment': ['Id', 'Name', 'Class', 'Starter', 'DefaultParty', 'Order', 'UnlockFloor', 'Weight', 'Notes'],
    'Progression': ['Key', 'Value', 'Notes'],
    'Tutorial': ['Stage', 'Room', 'Title', 'Enemies', 'DoorRewards', 'PlaceTip', 'FightTip', 'AfterTip', 'FailHint', 'GaugeAfter', 'Notes'],
    'Asset Registry': ['Id', 'Name', 'Kind', 'Path', 'Status', 'Source'],
}
NUMERIC = {'BaseHP', 'BaseDamage', 'BaseAttackPerSec', 'BaseDefensePct', 'MoveSpeed', 'AttackRange',
           'PreferredDistMin', 'PreferredDistMax', 'RetreatDistance', 'SmiteThreshold', 'HexReach', 'AutoCastTime', 'AutoWindup', 'Cooldown',
           'TriggerValue', 'InternalCooldown', 'Order', 'UnlockFloor', 'Weight', 'Room', 'GaugeAfter'} | {f'Effect{n}{k}' for n in (1, 2) for k in ('Value', 'Duration')}
WIDTH = {'Text': 60, 'Notes': 48, 'Personality': 44, 'AllowedStats': 40, 'AllowedTargetTypes': 30, 'AllowedTriggerModes': 34, 'DesignSheet': 34,
         'Path': 46, 'Source': 30, 'Name': 22, 'PersonalPassive': 22}

# ------------------------------------------------------------------ build
def build(force):
    if os.path.exists(BOOK) and not force: sys.exit(f'{BOOK} exists: it is the source of truth. Pass --force to rebuild it from the seed.')
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.worksheet.datavalidation import DataValidation
    sys.path.insert(0, os.path.dirname(__file__)); import roster_seed as S
    man = json.load(open(MAN, encoding='utf-8'))
    wb = Workbook(); wb.remove(wb.active)
    personal = {p['Owner']: p['Id'] for p in S.PERSONAL_PASSIVES}

    def eff(e, n):
        if not e: return {f'Effect{n}{k}': '' for k in EFX}
        return {f'Effect{n}{k}': e[k] for k in EFX}

    rows = {
        'Roster': [dict(Id=c['id'], Name=c['name'], Gender=c['gender'], Class='Basic' + c['class'].capitalize(), Starter='Yes' if c['starter'] else 'No',
                        PersonalPassive=personal[c['id']], Age=c['design'].get('age', ''), Personality=c['design']['personality'],
                        DesignSheet=c['approvedSheet'], Notes='') for c in man['characters']],
        'Basic Classes': [dict(c) for c in S.CLASSES],
        'Basic Attacks': [dict(Id=a['Id'], Class=a['Class'], Name=a['Name'], Text=a['Text'], **eff(a['Effect'], 1), Notes=a['Notes']) for a in S.ATTACKS],
        'Active Abilities': [dict(**{k: a[k] for k in ('Id', 'Class', 'Name', 'Text', 'Cooldown', 'AllowedTriggerModes')},
                                  **eff(a['Effects'][0], 1), **eff(a['Effects'][1] if len(a['Effects']) > 1 else None, 2), Notes=a['Notes']) for a in S.ACTIVES],
    }
    for sheet, src in (('Class Passives', S.CLASS_PASSIVES), ('Personal Passives', S.PERSONAL_PASSIVES)):
        rows[sheet] = [dict(**{k: p[k] for k in ('Id', 'Owner', 'Name', 'Text', 'Trigger', 'TriggerValue', 'InternalCooldown')},
                            **eff(p['Effects'][0], 1), **eff(p['Effects'][1] if len(p['Effects']) > 1 else None, 2), Notes=p['Notes']) for p in src]
    rows['Recruitment'] = [dict(Id=r['Id'], Name=r['Name'], Class=r['Class'], Starter=r['Starter'], UnlockFloor=0, Weight=1,
                                DefaultParty='Yes' if r['Id'] in S.DEFAULT_PARTY else 'No', Order=i + 1,
                                Notes='Owned from the start' if r['Starter'] == 'Yes' else 'Recruited with permits')
                           for i, r in enumerate(rows['Roster'])]
    rows['Progression'] = [dict(r) for r in S.PROGRESSION]
    rows['Tutorial'] = [dict(r) for r in S.TUTORIAL]
    rows['Asset Registry'] = asset_rows(man)

    head_font, head_fill = Font(name='Arial', bold=True, color='FFFFFF'), PatternFill('solid', fgColor='4A3F35')
    body, edit_fill = Font(name='Arial', size=10), PatternFill('solid', fgColor='FFF8E1')
    lists = wb.create_sheet('Lists')
    list_cols = {'Gender': GENDERS, 'YesNo': YESNO, 'Role': ROLES, 'Trigger': TRIGGERS, 'EffectType': EFFECT_TYPES, 'Target': TARGETS,
                 'Stat': STATS[1:], 'Class': [c['Class'] for c in S.CLASSES], 'AssetKind': ASSET_KINDS, 'AssetStatus': ASSET_STATUS}
    ranges = {}
    for i, (name, vals) in enumerate(list_cols.items(), start=1):
        col = chr(64 + i); lists.cell(1, i, name).font = head_font; lists.cell(1, i).fill = head_fill
        for j, v in enumerate(vals, start=2): lists.cell(j, i, v).font = body
        ranges[name] = f'Lists!${col}$2:${col}${len(vals) + 1}'
    lists.sheet_state = 'hidden'

    def dv_for(sheet, col):
        if col == 'Gender': return ranges['Gender']
        if col in ('Starter', 'Projectile', 'DefaultParty'): return ranges['YesNo']
        if col == 'RoleTag': return ranges['Role']
        if col == 'Trigger': return ranges['Trigger']
        if col.startswith('Effect') and col.endswith('Type'): return ranges['EffectType']
        if col.startswith('Effect') and col.endswith('Target'): return ranges['Target']
        if col.startswith('Effect') and col.endswith('Stat'): return ranges['Stat']
        if col == 'Class' and sheet != 'Basic Classes': return ranges['Class']
        if col == 'Kind': return ranges['AssetKind']
        if col == 'Status': return ranges['AssetStatus']
        if col == 'PersonalPassive': return "'Personal Passives'!$A$2:$A$200"
        if col == 'BasicAttack': return "'Basic Attacks'!$A$2:$A$50"
        if col == 'ActiveAbility': return "'Active Abilities'!$A$2:$A$50"
        if col == 'ClassPassive': return "'Class Passives'!$A$2:$A$50"
        return None

    for sheet, cols in SHEETS.items():
        ws = wb.create_sheet(sheet)
        for j, c in enumerate(cols, start=1):
            cell = ws.cell(1, j, c); cell.font = head_font; cell.fill = head_fill; cell.alignment = Alignment(vertical='center', wrap_text=True)
            ws.column_dimensions[cell.column_letter].width = WIDTH.get(c, max(12, len(c) + 3))
        for i, r in enumerate(rows[sheet], start=2):
            for j, c in enumerate(cols, start=1):
                v = r.get(c, '')
                cell = ws.cell(i, j, v); cell.font = body; cell.alignment = Alignment(vertical='top', wrap_text=c in WIDTH)
                if c in NUMERIC: cell.number_format = '0.###'
        last = max(len(rows[sheet]) + 1, 2)
        for j, c in enumerate(cols, start=1):
            src = dv_for(sheet, c)
            letter = ws.cell(1, j).column_letter
            if src:
                dv = DataValidation(type='list', formula1=f'={src}', allow_blank=True, showErrorMessage=True,
                                    errorTitle='Not on the list', error=f'Pick a {c} from the list (see Documentation).')
                ws.add_data_validation(dv); dv.add(f'{letter}2:{letter}{last + 40}')
            elif c in NUMERIC:
                dv = DataValidation(type='decimal', operator='between', formula1='-1000', formula2='100000', allow_blank=True,
                                    showErrorMessage=True, errorTitle='Number', error=f'{c} must be a number.')
                ws.add_data_validation(dv); dv.add(f'{letter}2:{letter}{last + 40}')
        ws.freeze_panes = 'C2' if sheet != 'Asset Registry' else 'B2'
        ws.auto_filter.ref = f'A1:{ws.cell(1, len(cols)).column_letter}{last}'
        ws.row_dimensions[1].height = 30
    doc_sheet(wb, head_font, head_fill, body, edit_fill)
    wb.move_sheet('Documentation', offset=-(len(wb.sheetnames) - 1))
    os.makedirs(os.path.dirname(BOOK), exist_ok=True); wb.save(BOOK); print('built', BOOK)

def doc_sheet(wb, head_font, head_fill, body, edit_fill):
    from openpyxl.styles import Alignment, Font
    ws = wb.create_sheet('Documentation'); ws.column_dimensions['A'].width = 26; ws.column_dimensions['B'].width = 110
    lines = [
        ('Blessed Company roster workbook', ''),
        ('What this is', 'The source of truth for the 20 starting characters and the five basic class kits. The game reads data/*.csv; this workbook writes the rows it owns there.'),
        ('How to change something', '1. Edit a cell on any sheet (dropdowns show the allowed values). 2. Save. 3. Run: python tools/roster/roster_workbook.py import  4. Run: npm test (or npm run dev to play).'),
        ('Check without writing', 'python tools/roster/roster_workbook.py check  (lists every problem; nothing is written).'),
        ('What import writes', 'data/ClassData.csv (Basic* rows), data/AbilityData.csv (active ability rows), data/AbilityEffectData.csv (effect rows of every kit and passive id), and the whole of data/CharacterData.csv, data/PassiveData.csv, data/BasicClassData.csv, data/SkillText.csv, data/ProgressionData.csv (party slots, recruitment, Renown) and data/TutorialData.csv (Training 1 and Training 2, by Stage). Other rows (shipped heroes, enemies) are left alone.'),
        ('Safety', 'Import validates everything first and writes all files or none. Running it twice gives identical files.'),
        ('Editable cells', 'Every cell below the header row on the data sheets. Ids are stable: do not rename an Id that is already in the game (saves store them).'),
        ('Example row', 'Personal Passives: Riposte | ftr_02 | Riposte | When an enemy in reach hits her... | OnHitTaken | 0 | 3 | Damage | TriggerUnit | | 0.8 | 0'),
        ('Numbers', 'All combat numbers are DRAFT placeholders pending playtest. Value is a scale (damage, heal), a fraction (stat, shield) or seconds (ReduceCooldown). Duration is seconds, or a radius in world units for area targets.'),
        ('Text', 'Player-facing Text: present tense, plain, "health" not HP, no exclamation marks.'),
        ('Assets', 'Asset Registry lists every file for each character; refresh it with: python tools/roster/roster_workbook.py assets'),
        ('', ''), ('Triggers', ''),
    ] + [(k, v) for k, v in TRIGGER_DOC.items()] + [('', ''), ('Effect types', '')] + [(k, v) for k, v in EFFECT_DOC.items()] + \
        [('', ''), ('Targets', '')] + [(k, v) for k, v in TARGET_DOC.items()]
    for i, (a, b) in enumerate(lines, start=1):
        ca, cb = ws.cell(i, 1, a), ws.cell(i, 2, b)
        for c in (ca, cb): c.font = body; c.alignment = Alignment(wrap_text=True, vertical='top')
        if b == '' and a: ca.font = Font(name='Arial', bold=True, size=12 if i == 1 else 11)
    ws['A1'].font = Font(name='Arial', bold=True, size=14)

def asset_rows(man):
    out = []
    for c in man['characters']:
        i = c['id']
        files = [('design sheet', c['approvedSheet'], 'Phase One approval (manifest.json)'),
                 ('idle sprite', f'public/assets/heroes/{i}_sprite.png', 'Codex + make_sprite.py from the approved sheet'),
                 ('KO sprite', f'public/assets/heroes/{i}_ko.png', 'Codex + make_sprite.py from the idle sprite'),
                 ('portrait', f'public/assets/heroes/{i}_art.webp', 'Codex + make_portrait.py from the approved sheet'),
                 ('face', f'public/assets/heroes/{i}_face.webp', 'make_portrait.py crop of the portrait')]
        for kind, path, src in files:
            ok = os.path.exists(os.path.join(ROOT, path))
            out.append(dict(Id=i, Name=c['name'], Kind=kind, Path=path, Status=('Approved' if kind == 'design sheet' else 'Installed') if ok else 'Missing', Source=src))
    for cls in ('fighter', 'healer', 'caster', 'archer', 'rogue'):
        for f in sorted(os.listdir(os.path.join(ROOT, 'public', 'assets', 'fx'))):
            if f.startswith(f'basic_{cls}_'):
                out.append(dict(Id=f'Basic{cls.capitalize()}', Name=cls.capitalize() + ' class', Kind='VFX', Path=f'public/assets/fx/{f}', Status='Installed', Source='Codex + make_vfx.py'))
    return out

def upgrade():
    """Brings an existing workbook up to the current layout without touching anything already in it: adds missing sheets (from
    roster_seed.py), appends missing columns to the Recruitment sheet with their default values, extends the dropdown lists."""
    from openpyxl import load_workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    sys.path.insert(0, os.path.dirname(__file__)); import roster_seed as S
    wb = load_workbook(BOOK)
    head_font, head_fill, body = Font(name='Arial', bold=True, color='FFFFFF'), PatternFill('solid', fgColor='4A3F35'), Font(name='Arial', size=10)
    changed = []
    ws = wb['Recruitment']; head = [c.value for c in ws[1]]
    for col, default in (('UnlockFloor', 0), ('Weight', 1)):
        if col in head: continue
        j = len(head) + 1; head.append(col)
        c = ws.cell(1, j, col); c.font = head_font; c.fill = head_fill
        for i in range(2, ws.max_row + 1):
            if ws.cell(i, 1).value: ws.cell(i, j, default).font = body
        changed.append(f'Recruitment.{col}')
    if 'Tutorial' in wb.sheetnames and wb['Tutorial'].cell(1, 1).value != 'Stage':   # Training 2 (Dec 9): rows gain a Stage, old rows are Stage 1
        ws = wb['Tutorial']; ws.insert_cols(1)
        c = ws.cell(1, 1, 'Stage'); c.font = head_font; c.fill = head_fill
        for i in range(2, ws.max_row + 1):
            if ws.cell(i, 2).value is not None: ws.cell(i, 1, 1).font = body
        for r in (r for r in S.TUTORIAL if r['Stage'] == 2):
            i = ws.max_row + 1
            for j, k in enumerate(SHEETS['Tutorial'], start=1): ws.cell(i, j, r.get(k, '')).font = body
        changed.append('Tutorial.Stage and the Training 2 rows')
    for sheet, src in (('Progression', S.PROGRESSION), ('Tutorial', S.TUTORIAL)):
        if sheet in wb.sheetnames: continue
        w = wb.create_sheet(sheet); cols = SHEETS[sheet]
        for j, c in enumerate(cols, start=1):
            cell = w.cell(1, j, c); cell.font = head_font; cell.fill = head_fill
            w.column_dimensions[cell.column_letter].width = {'Notes': 48, 'PlaceTip': 60, 'FightTip': 50, 'AfterTip': 50, 'FailHint': 50, 'Enemies': 28}.get(c, max(12, len(c) + 3))
        for i, r in enumerate(src, start=2):
            for j, c in enumerate(cols, start=1):
                cell = w.cell(i, j, r.get(c, '')); cell.font = body; cell.alignment = Alignment(vertical='top', wrap_text=c in ('Notes', 'PlaceTip', 'FightTip', 'AfterTip', 'FailHint'))
        w.freeze_panes = 'B2'; changed.append(sheet)
    lists = wb['Lists']; lhead = [c.value for c in lists[1]]
    for name, vals in (('Trigger', TRIGGERS), ('EffectType', EFFECT_TYPES), ('Target', TARGETS)):
        j = lhead.index(name) + 1
        have = [lists.cell(i, j).value for i in range(2, lists.max_row + 2) if lists.cell(i, j).value]
        for v in vals:
            if v not in have: lists.cell(len(have) + 2, j, v).font = body; have.append(v); changed.append(f'Lists.{name}.{v}')
        col = lists.cell(1, j).column_letter
        for w in wb.worksheets:   # every dropdown on that list reaches the new last row
            for dv in w.data_validations.dataValidation:
                if dv.formula1 and f'Lists!${col}$2:' in dv.formula1: dv.formula1 = f'=Lists!${col}$2:${col}${len(have) + 1}'
    wb.save(BOOK); print('upgraded:', ', '.join(changed) if changed else 'nothing to do')

def assets():
    from openpyxl import load_workbook
    from openpyxl.styles import Font
    wb = load_workbook(BOOK); ws = wb['Asset Registry']; man = json.load(open(MAN, encoding='utf-8'))
    ws.delete_rows(2, ws.max_row)
    cols = SHEETS['Asset Registry']
    for i, r in enumerate(asset_rows(man), start=2):
        for j, c in enumerate(cols, start=1): ws.cell(i, j, r[c]).font = Font(name='Arial', size=10)
    ws.auto_filter.ref = f'A1:F{ws.max_row}'
    wb.save(BOOK); print('asset registry rows', ws.max_row - 1)

# ------------------------------------------------------------------ read + validate
def read_book():
    from openpyxl import load_workbook
    if not os.path.exists(BOOK): sys.exit(f'missing {BOOK}; run build first')
    wb = load_workbook(BOOK, data_only=True)
    out = {}
    for sheet, cols in SHEETS.items():
        if sheet not in wb.sheetnames: sys.exit(f'sheet "{sheet}" is missing')
        ws = wb[sheet]; head = [c.value for c in ws[1]]
        miss = [c for c in cols if c not in head]
        if miss: sys.exit(f'{sheet}: missing columns {miss}')
        rows = []
        for r in ws.iter_rows(min_row=2, values_only=True):
            if all(v in (None, '') for v in r): continue
            d = {c: r[head.index(c)] for c in cols}
            d = {k: ('' if v is None else v) for k, v in d.items()}
            d = {k: (v.strip() if isinstance(v, str) else v) for k, v in d.items()}
            d['_row'] = len(rows) + 2; rows.append(d)
        out[sheet] = rows
    return out

def validate(b):
    err = []
    def e(sheet, r, msg): err.append(f'{sheet} row {r["_row"]}: {msg}')
    for sheet, rows in b.items():
        for r in rows:
            for k in NUMERIC & set(r):
                v = r[k]
                if v == '' and (k.startswith('Effect') or k in ('SmiteThreshold', 'TriggerValue', 'InternalCooldown')): continue
                if not isinstance(v, (int, float)) or isinstance(v, bool): e(sheet, r, f'{k} must be a number (got {v!r})')
    classes = {c['Class']: c for c in b['Basic Classes']}
    for c in b['Basic Classes']:
        if not str(c['Class']).startswith('Basic'): e('Basic Classes', c, 'Class ids start with "Basic" (the goblin Archer already uses "Archer")')
        if c['RoleTag'] not in ROLES: e('Basic Classes', c, f'RoleTag {c["RoleTag"]!r} is not one of {ROLES}')
        if c['Projectile'] not in YESNO: e('Basic Classes', c, 'Projectile is Yes or No')
        for k in ('BaseHP', 'BaseAttackPerSec', 'MoveSpeed', 'AttackRange', 'HexReach'):
            if isinstance(c[k], (int, float)) and c[k] <= 0: e('Basic Classes', c, f'{k} must be above 0')
        for k in ('AllowedStats', 'AllowedTargetTypes'):
            if ',' in str(c[k]): e('Basic Classes', c, f'{k} may not contain a comma (the combat reader splits on commas)')
    attacks = {a['Id']: a for a in b['Basic Attacks']}
    actives = {a['Id']: a for a in b['Active Abilities']}
    cpass = {p['Id']: p for p in b['Class Passives']}
    ppass = {p['Id']: p for p in b['Personal Passives']}
    all_ids = list(attacks) + list(actives) + list(cpass) + list(ppass)
    for i in set(all_ids):
        if all_ids.count(i) > 1: err.append(f'id {i} is used on more than one sheet')
    for c in b['Basic Classes']:
        for col, table in (('BasicAttack', attacks), ('ActiveAbility', actives), ('ClassPassive', cpass)):
            if c[col] not in table: e('Basic Classes', c, f'{col} {c[col]!r} is not on its sheet')
            elif table[c[col]].get('Class', table[c[col]].get('Owner')) != c['Class']: e('Basic Classes', c, f'{col} {c[col]} belongs to another class')
    def check_fx(sheet, r, n, required):
        t = r[f'Effect{n}Type']
        if t == '':
            if required: e(sheet, r, f'Effect{n} is needed')
            return
        if t not in EFFECT_TYPES: e(sheet, r, f'Effect{n}Type {t!r} is not one of {EFFECT_TYPES}')
        if r[f'Effect{n}Target'] not in TARGETS: e(sheet, r, f'Effect{n}Target {r[f"Effect{n}Target"]!r} is not one of the targets')
        if r[f'Effect{n}Stat'] not in STATS: e(sheet, r, f'Effect{n}Stat {r[f"Effect{n}Stat"]!r} is not a known stat')
        if t == 'ApplyModifier' and r[f'Effect{n}Stat'] == '': e(sheet, r, f'Effect{n} ApplyModifier needs a Stat')
        v = r[f'Effect{n}Value']
        if not isinstance(v, (int, float)): e(sheet, r, f'Effect{n}Value is needed')
        elif t != 'ApplyModifier' and v < 0: e(sheet, r, f'Effect{n}Value may only be negative for ApplyModifier')
        elif t == 'ApplyModifier' and v == -1: e(sheet, r, f'Effect{n}Value -1 means "not set" in the game data; use another value')
        d = r[f'Effect{n}Duration']
        if t in ('ApplyModifier', 'Shield') and not (isinstance(d, (int, float)) and d > 0): e(sheet, r, f'Effect{n} {t} needs a Duration above 0')
    for a in b['Basic Attacks']:
        if a['Class'] not in classes: e('Basic Attacks', a, f'Class {a["Class"]!r} unknown')
        check_fx('Basic Attacks', a, 1, False)
        if a['Effect1Type'] not in ('', 'Heal'): e('Basic Attacks', a, 'a basic attack effect can only be Heal (its heal scale)')
    for a in b['Active Abilities']:
        if a['Class'] not in classes: e('Active Abilities', a, f'Class {a["Class"]!r} unknown')
        if not (isinstance(a['Cooldown'], (int, float)) and a['Cooldown'] > 0): e('Active Abilities', a, 'Cooldown must be above 0')
        check_fx('Active Abilities', a, 1, True); check_fx('Active Abilities', a, 2, False)
        if ',' in str(a['Notes']) or ',' in str(a['AllowedTriggerModes']): e('Active Abilities', a, 'Notes and AllowedTriggerModes may not contain commas')
    roster = {r['Id']: r for r in b['Roster']}
    for sheet, table, owners in (('Class Passives', cpass, classes), ('Personal Passives', ppass, roster)):
        for p in table.values():
            if p['Owner'] not in owners: e(sheet, p, f'Owner {p["Owner"]!r} unknown')
            if p['Trigger'] not in TRIGGERS: e(sheet, p, f'Trigger {p["Trigger"]!r} is not one of the triggers (Documentation)')
            tv = p['TriggerValue']
            if p['Trigger'] in ('EveryNthAttack', 'Periodic') and not (isinstance(tv, (int, float)) and tv >= 1): e(sheet, p, f'{p["Trigger"]} needs a TriggerValue of at least 1')
            if 'Below' in p['Trigger'] and not (isinstance(tv, (int, float)) and 0 < tv < 1): e(sheet, p, f'{p["Trigger"]} needs a TriggerValue between 0 and 1 (health share)')
            check_fx(sheet, p, 1, True); check_fx(sheet, p, 2, False)
    owned = [p['Owner'] for p in ppass.values()]
    for c in b['Roster']:
        if c['Gender'] not in GENDERS: e('Roster', c, 'Gender is Female or Male')
        if c['Class'] not in classes: e('Roster', c, f'Class {c["Class"]!r} unknown')
        if c['Starter'] not in YESNO: e('Roster', c, 'Starter is Yes or No')
        if c['PersonalPassive'] not in ppass: e('Roster', c, f'PersonalPassive {c["PersonalPassive"]!r} is not on Personal Passives')
        elif ppass[c['PersonalPassive']]['Owner'] != c['Id']: e('Roster', c, f'PersonalPassive {c["PersonalPassive"]} is owned by {ppass[c["PersonalPassive"]]["Owner"]}')
        if owned.count(c['Id']) != 1: e('Roster', c, 'needs exactly one personal passive')
    ids = [c['Id'] for c in b['Roster']]; names = [c['Name'] for c in b['Roster']]
    for x in set(ids):
        if ids.count(x) > 1: err.append(f'Roster: Id {x} is used twice')
    for x in set(names):
        if names.count(x) > 1: err.append(f'Roster: Name {x} is used twice')
    for cl in classes:
        n = sum(1 for c in b['Roster'] if c['Class'] == cl and c['Starter'] == 'Yes')
        if n != 1: err.append(f'Roster: class {cl} has {n} starters (needs exactly 1)')
    rec = {r['Id']: r for r in b['Recruitment']}
    if set(rec) != set(roster): err.append(f'Recruitment must list exactly the Roster ids (extra {sorted(set(rec) - set(roster))}, missing {sorted(set(roster) - set(rec))})')
    for r in b['Recruitment']:
        if r['Id'] in roster and (r['Name'] != roster[r['Id']]['Name'] or r['Class'] != roster[r['Id']]['Class'] or r['Starter'] != roster[r['Id']]['Starter']):
            e('Recruitment', r, 'Name, Class and Starter must match the Roster sheet')
        if r['DefaultParty'] not in YESNO: e('Recruitment', r, 'DefaultParty is Yes or No')
        if r['DefaultParty'] == 'Yes' and r['Starter'] != 'Yes': e('Recruitment', r, 'only a starter can be in the default party')
        if not (isinstance(r['UnlockFloor'], (int, float)) and r['UnlockFloor'] >= 0): e('Recruitment', r, 'UnlockFloor is 0 (eligible from the start) or the floor to clear first')
        if not (isinstance(r['Weight'], (int, float)) and r['Weight'] > 0): e('Recruitment', r, 'Weight must be above 0')
    dp = sum(1 for r in b['Recruitment'] if r['DefaultParty'] == 'Yes')
    if not 1 <= dp <= 3: err.append(f'Recruitment: {dp} characters in the default party (1 to 3: the starting party size)')
    prog = {r['Key']: r for r in b['Progression']}
    for k in PROGRESSION_KEYS:
        if k not in prog: err.append(f'Progression: key {k} is missing')
    for k, r in prog.items():
        if k not in PROGRESSION_KEYS: e('Progression', r, f'unknown key {k!r} (keys: {PROGRESSION_KEYS})')
        elif k not in PROGRESSION_TEXT and not (isinstance(r['Value'], (int, float)) and r['Value'] >= 0): e('Progression', r, f'{k} must be a number 0 or above')
    if 'TutorialParty' in prog:
        party = [x for x in str(prog['TutorialParty']['Value']).split('|') if x]
        if not 1 <= len(party) <= 3 or any(x not in roster or roster[x]['Starter'] != 'Yes' for x in party): e('Progression', prog['TutorialParty'], 'TutorialParty is 1 to 3 starter ids joined by |')
    if 'StartingPartySlots' in prog and 'MaxPartySlots' in prog and isinstance(prog['StartingPartySlots']['Value'], (int, float)):
        if not 1 <= prog['StartingPartySlots']['Value'] <= prog['MaxPartySlots']['Value'] <= 4: e('Progression', prog['MaxPartySlots'], 'need 1 <= StartingPartySlots <= MaxPartySlots <= 4')
    if any(t['Stage'] not in (1, 2) for t in b['Tutorial']): err.append('Tutorial: Stage is 1 (Training 1) or 2 (Training 2)')
    for stage in (1, 2):
        rooms = [t['Room'] for t in b['Tutorial'] if t['Stage'] == stage]
        if rooms != list(range(1, len(rooms) + 1)) or not 2 <= len(rooms) <= 8: err.append(f'Tutorial: Stage {stage} Room must count 1, 2, 3 ... (2 to 8 rooms)')
    for t in b['Tutorial']:
        en = [x for x in str(t['Enemies']).split('|') if x]
        if not en or any(x not in ENEMIES for x in en): e('Tutorial', t, f'Enemies is a | list of {ENEMIES}')
        rw = [x for x in str(t['DoorRewards']).split('|') if x]
        if any(x not in REWARDS for x in rw): e('Tutorial', t, f'DoorRewards is a | list of {REWARDS} (empty = gold)')
        if not (isinstance(t['GaugeAfter'], (int, float)) and 0 <= t['GaugeAfter'] <= 1): e('Tutorial', t, 'GaugeAfter is a share of the gauge, 0 to 1')
        for k in ('PlaceTip', 'FightTip', 'AfterTip', 'FailHint', 'Title'):
            if '\n' in str(t[k]): e('Tutorial', t, f'{k} may not hold a line break')
    return err

# ------------------------------------------------------------------ import
def num(v):
    if v == '' or v is None: return ''
    f = float(v)
    return str(int(f)) if f == int(f) else repr(round(f, 6))

def read_csv(name):
    p = os.path.join(DATA, name)
    if not os.path.exists(p): return None, []
    text = open(p, encoding='utf-8', newline='').read()
    lines = [l for l in text.replace('\r\n', '\n').split('\n') if l != '']
    return lines[0].split(','), [l for l in lines[1:]]

def naive_table(name, key_col, owned, new_rows):
    """Rewrite a naive-comma table: keep unowned lines verbatim and in place; the workbook's rows replace the owned lines where the first
    owned line was (appended if there was none), so rows the workbook does not own (the Dec 16 advanced-class rows) survive and a second
    import changes nothing."""
    head, lines = read_csv(name)
    k = head.index(key_col)
    built = []
    for r in new_rows:
        cells = [str(r.get(h, '')) for h in head]
        bad = [c for c in cells if ',' in c or '\n' in c]
        if bad: raise ValueError(f'{name}: a cell for {r.get(key_col)} contains a comma or line break: {bad}')
        built.append(','.join(cells))
    out, placed = [','.join(head)], False
    for l in lines:
        if not l.startswith('#') and l.split(',')[k] in owned:
            if not placed: out += built; placed = True
        else:
            out.append(l)
    if not placed: out += built
    return '\n'.join(out) + '\n'

def quoted_table(head, rows):
    buf = io.StringIO(); w = csv.writer(buf, lineterminator='\n')
    w.writerow(head)
    for r in rows: w.writerow([r.get(h, '') for h in head])
    return buf.getvalue()

def merged_quoted(name, head, owner_col, owned_owners, new_rows):
    """Like quoted_table, but rows whose owner the workbook does not own stay (verbatim, in place); owned rows are replaced at the first owned position."""
    p = os.path.join(DATA, name)
    old = list(csv.DictReader(open(p, encoding='utf-8', newline=''))) if os.path.exists(p) else []
    built = [{h: r.get(h, '') for h in head} for r in new_rows]
    rows, placed = [], False
    for r in old:
        if r.get(owner_col, '') in owned_owners:
            if not placed: rows += built; placed = True
        else:
            rows.append({h: r.get(h, '') for h in head})
    if not placed: rows += built
    return quoted_table(head, rows)

def effects_of(owner_id, r, slots):
    out = []
    for n in slots:
        if r.get(f'Effect{n}Type', '') == '': continue
        out.append(dict(Name=f'{owner_id}_{n}', AbilityId=owner_id, Order=str(n - 1), EffectType=r[f'Effect{n}Type'], TargetSelector=r[f'Effect{n}Target'],
                        Stat=r[f'Effect{n}Stat'], Value=num(r[f'Effect{n}Value']), Duration=num(r[f'Effect{n}Duration'] or 0), Notes='roster workbook'))
    return out

def outputs(b):
    classes = b['Basic Classes']
    owned_classes = {c['Class'] for c in classes}
    head, lines = read_csv('ClassData.csv')
    owned_classes |= {l.split(',')[0] for l in lines if l.split(',')[0].startswith('Basic')}
    cls_rows = [dict(Name=c['Class'], RoleTag=c['RoleTag'], BaseHP=num(c['BaseHP']), BaseDamage=num(c['BaseDamage']), BaseAttackPerSec=num(c['BaseAttackPerSec']),
                     BaseDefensePct=num(c['BaseDefensePct']), AutoActionId=c['BasicAttack'], AbilityId=c['ActiveAbility'],
                     AllowedStats=c['AllowedStats'], AllowedTargetTypes=c['AllowedTargetTypes'], AllowedTriggerModes='OnCooldown|SaveForBossOrElite|PackIsLarge|AllyIsLow',
                     MoveSpeed=num(c['MoveSpeed']), AttackRange=num(c['AttackRange']),
                     PreferredDistMin=num(c['PreferredDistMin']), PreferredDistMax=num(c['PreferredDistMax']), RetreatDistance=num(c['RetreatDistance']),
                     SmiteThreshold=num(c['SmiteThreshold'] if c['SmiteThreshold'] != '' else -1), ExtraAbilityIds='', PassiveId=c['ClassPassive']) for c in classes]
    kit_ids = {a['Id'] for a in b['Basic Attacks']} | {a['Id'] for a in b['Active Abilities']} | {p['Id'] for p in b['Class Passives']} | {p['Id'] for p in b['Personal Passives']}
    _, ab_lines = read_csv('AbilityData.csv'); _, ef_lines = read_csv('AbilityEffectData.csv')
    prev_pass = {r['Id'] for r in csv.DictReader(open(os.path.join(DATA, 'PassiveData.csv'), encoding='utf-8'))} if os.path.exists(os.path.join(DATA, 'PassiveData.csv')) else set()
    prev_skill = {r['Id'] for r in csv.DictReader(open(os.path.join(DATA, 'SkillText.csv'), encoding='utf-8')) if r['Owner'] in owned_classes} if os.path.exists(os.path.join(DATA, 'SkillText.csv')) else set()   # advanced-class rows (other owners) are not the workbook's
    owned_fx = kit_ids | prev_pass | prev_skill
    ab_rows = [dict(Name=a['Id'], Cooldown=num(a['Cooldown']), EffectIds='|'.join(f'{a["Id"]}_{n}' for n in (1, 2) if a[f'Effect{n}Type'] != ''),
                    AllowedTriggerModes=a['AllowedTriggerModes'], Notes=(a['Notes'] or 'roster workbook')) for a in b['Active Abilities']]
    fx_rows = []
    for a in b['Basic Attacks']: fx_rows += effects_of(a['Id'], a, (1,))
    for a in b['Active Abilities']: fx_rows += effects_of(a['Id'], a, (1, 2))
    for p in b['Class Passives'] + b['Personal Passives']: fx_rows += effects_of(p['Id'], p, (1, 2))
    rec = {r['Id']: r for r in b['Recruitment']}
    out = {
        'ClassData.csv': naive_table('ClassData.csv', 'Name', owned_classes, cls_rows),
        'AbilityData.csv': naive_table('AbilityData.csv', 'Name', owned_fx, ab_rows),
        'AbilityEffectData.csv': naive_table('AbilityEffectData.csv', 'AbilityId', owned_fx, fx_rows),
        'BasicClassData.csv': quoted_table(['Class', 'DisplayName', 'HexReach', 'AutoCastTime', 'AutoWindup', 'Projectile'],
                                           [dict(Class=c['Class'], DisplayName=c['DisplayName'], HexReach=num(c['HexReach']), AutoCastTime=num(c['AutoCastTime'] or 0),
                                                 AutoWindup=num(c['AutoWindup'] or 0), Projectile='true' if c['Projectile'] == 'Yes' else 'false') for c in classes]),
        'CharacterData.csv': quoted_table(['Id', 'Name', 'Gender', 'Class', 'Starter', 'PersonalPassiveId', 'UnlockFloor', 'Weight', 'DefaultParty', 'Order'],
                                          [dict(Id=c['Id'], Name=c['Name'], Gender=c['Gender'], Class=c['Class'], Starter='true' if c['Starter'] == 'Yes' else 'false',
                                                PersonalPassiveId=c['PersonalPassive'], UnlockFloor=num(rec[c['Id']]['UnlockFloor'] or 0), Weight=num(rec[c['Id']]['Weight'] or 1),
                                                DefaultParty='true' if rec[c['Id']]['DefaultParty'] == 'Yes' else 'false', Order=num(rec[c['Id']]['Order'] or 0))
                                           for c in sorted(b['Roster'], key=lambda c: rec[c['Id']]['Order'] or 0)]),
        'PassiveData.csv': quoted_table(['Id', 'Name', 'Kind', 'Owner', 'Trigger', 'TriggerValue', 'InternalCooldown', 'Text'],
                                        [dict(Id=p['Id'], Name=p['Name'], Kind=k, Owner=p['Owner'], Trigger=p['Trigger'], TriggerValue=num(p['TriggerValue'] or 0),
                                              InternalCooldown=num(p['InternalCooldown'] or 0), Text=p['Text'])
                                         for k, rows in (('Class', b['Class Passives']), ('Personal', b['Personal Passives'])) for p in rows]),
        'SkillText.csv': merged_quoted('SkillText.csv', ['Id', 'Name', 'Text', 'Kind', 'Owner'], 'Owner', owned_classes,
                                       [dict(Id=a['Id'], Name=a['Name'], Text=a['Text'], Kind='attack', Owner=a['Class']) for a in b['Basic Attacks']] +
                                       [dict(Id=a['Id'], Name=a['Name'], Text=a['Text'], Kind='ability', Owner=a['Class']) for a in b['Active Abilities']]),
        'ProgressionData.csv': quoted_table(['Key', 'Value', 'Notes'], [dict(Key=r['Key'], Value=(str(r['Value']) if r['Key'] in PROGRESSION_TEXT else num(r['Value'])), Notes=r['Notes'])
                                                                        for r in b['Progression']]),
        'TutorialData.csv': quoted_table(SHEETS['Tutorial'], [{**{k: t[k] for k in SHEETS['Tutorial']}, 'Stage': num(t['Stage']), 'Room': num(t['Room']), 'GaugeAfter': num(t['GaugeAfter'])}
                                                               for t in b['Tutorial']]),
    }
    return out

def do_import():
    b = read_book(); err = validate(b)
    if err: print('\n'.join(err)); sys.exit(f'{len(err)} problem(s): nothing was written')
    out = outputs(b)
    tmps = []
    try:
        for name, text in out.items():
            p = os.path.join(DATA, name) + '.tmp'
            open(p, 'w', encoding='utf-8', newline='').write(text); tmps.append(p)
        changed = []
        for name, text in out.items():
            p = os.path.join(DATA, name)
            old = open(p, encoding='utf-8', newline='').read() if os.path.exists(p) else None
            os.replace(p + '.tmp', p)
            if old != text: changed.append(name)
        print('imported:', ', '.join(f'{n} ({"changed" if n in changed else "unchanged"})' for n in out))
    finally:
        for p in tmps:
            if os.path.exists(p): os.remove(p)

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: sys.exit(__doc__)
    if a[0] == 'build': build('--force' in a)
    elif a[0] == 'check':
        err = validate(read_book()); print('\n'.join(err) if err else 'workbook OK'); sys.exit(1 if err else 0)
    elif a[0] == 'import': do_import()
    elif a[0] == 'assets': assets()
    elif a[0] == 'upgrade': upgrade()
    else: sys.exit(__doc__)
