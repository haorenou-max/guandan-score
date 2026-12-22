#!/usr/bin/env python3
"""全屏移动网页版冒烟：两击记分、归属色、本机保存、撤销、重开、无边框无溢出。"""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
TARGET = ROOT / 'web' / 'index.html'


def home(page):
    return page.locator('[data-mp-page="pages/index/index"]').first


def level(page):
    el = page.locator('[data-level-owner]').first
    style = el.evaluate('e => ({ color: getComputedStyle(e).color, size: getComputedStyle(e).fontSize, weight: getComputedStyle(e).fontWeight })')
    return el.get_attribute('data-level-owner'), style


def set_state(page, **overrides):
    base = {'levels': [0, 0], 'current': 0, 'currentTeam': None, 'history': [], 'names': ['我方', '对方'], 'flash': '', 'mode': 'official', 'aFails': [0, 0], 'winner': None, 'seg': 1}
    base.update(overrides)
    page.evaluate("s => localStorage.setItem('guandan-score-web-v4', JSON.stringify(s))", base)
    page.reload()
    page.wait_for_selector('[data-web-reset]', timeout=15000)


def click_head_mate(page, team_index, mate_label):
    home(page).get_by_text(mate_label, exact=True).nth(team_index).click()
    home(page).get_by_text('头游', exact=True).nth(team_index).click()


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(TARGET.as_uri())
    page.wait_for_selector('[data-web-reset]', timeout=15000)
    assert page.title() == '掼蛋记分器', f'页面标题不对：{page.title()}'
    assert '掼蛋记分器' in page.locator('body').inner_text(), '页面头部没改名'
    assert '第 1 局' in page.locator('body').inner_text(), '网页版缺局数提示'
    assert '9:41' not in page.locator('body').inner_text(), '网页版不应有微信状态栏'
    assert page.locator('[data-mp-tabbar-config]').count() == 0, '网页版不应有微信 tabBar 外壳'
    t_init = home(page).inner_text()
    assert '我方级 2' in t_init and '对方级 2' in t_init, '首次打开应默认两队都打 2'

    # 从干净状态开始
    page.locator('[data-web-reset]').first.click()
    page.wait_for_load_state('load')
    t0 = home(page).inner_text()
    assert '我方级 2' in t0 and '对方级 2' in t0, '重开后未回到 2 / 2'
    owner, style = level(page)
    assert owner == 'none' and style['color'] == 'rgb(21, 23, 25)', f'首副本级数字应中性黑：{owner} {style}'
    assert float(style['size'].rstrip('px')) >= 96 and style['weight'] == '900', f'本级数字不够大/粗：{style}'

    # 黑牌同队点两下：对方头游 + 三游 → 对方升 2 到 4，全场打 4
    home(page).get_by_text('三游', exact=True).nth(1).click()
    home(page).get_by_text('头游', exact=True).nth(1).click()
    t1 = home(page).inner_text()
    assert '我方级 2' in t1 and '对方级 4' in t1, f'两击记分结果不对：{t1[:200]}'
    assert '上副由对方升到本级' in t1, '本级来源没切成对方'
    owner, style = level(page)
    assert owner == 'them' and style['color'] == 'rgb(21, 23, 25)', f'对方本级数字应墨黑：{owner} {style}'

    # 刷新后仍保留
    page.reload()
    page.wait_for_selector('[data-mp-page="pages/index/index"]', timeout=15000)
    t2 = home(page).inner_text()
    assert '对方级 4' in t2, '刷新后本机保存失效'

    # 切到记录页撤销，再回首屏
    assert page.locator('[data-web-tab]').count() == 3, '底部导航应为 3 项（记分 / 记录 / 规则）'
    page.locator('[data-web-tab="记录"]').first.click()
    detail = page.locator('[data-mp-page="pages/history/history"]').first
    d_text = detail.inner_text()
    assert '全部记录' in d_text, '记录页标题丢了'
    assert '最新可撤' not in d_text, '记录页标题还留着「最新可撤」'
    assert '撤销' in d_text, '记录页没有撤销'
    assert page.locator('[data-undo-id]').count() == 1, '每一副都应有撤销按钮'
    assert page.locator('[data-web-undo]').count() == 0, '记录页头部不应再有撤销按钮'
    detail.get_by_text('撤销', exact=True).first.click()
    page.locator('[data-web-tab="记分"]').first.click()
    t3 = home(page).inner_text()
    assert '我方级 2' in t3 and '对方级 2' in t3, '撤销后未回到 2 / 2'

    # 规则页只留规则：没有撤销、没有重开
    page.locator('[data-web-tab="规则"]').first.click()
    assert page.locator('[data-web-reset]').count() == 0, '规则页不该有重开按钮'
    assert page.locator('[data-web-undo]').count() == 0, '规则页不该有撤销按钮'

    # 规则页有四种模式可切换
    page.locator('[data-web-tab="规则"]').first.click()
    assert page.locator('[data-mode]').count() == 4, '过 A 模式按钮不是 4 个'
    page.locator('[data-mode="official"]').first.click()
    page.locator('[data-web-tab="记分"]').first.click()

    # 进贡：我方头游 + 我方末游 → 队内进贡，对方二三游不用贡
    set_state(page)
    click_head_mate(page, 0, '末游')
    t_gong_self = page.locator('body').inner_text()
    assert '我方末游向我方头游进贡' in t_gong_self, f'队内进贡文案不对：{t_gong_self[:300]}'
    assert '对方是二游三游，不用进贡' in t_gong_self, '没说明对方不用进贡'

    # 进贡：对方头游 + 对方末游 → 同样是队内进贡
    set_state(page)
    click_head_mate(page, 1, '末游')
    t_gong_them = page.locator('body').inner_text()
    assert '对方末游向对方头游进贡' in t_gong_them, f'对方队内进贡文案不对：{t_gong_them[:300]}'
    assert '我方是二游三游，不用进贡' in t_gong_them, '没说明我方不用进贡'

    # 进贡：我方头游 + 我方三游，末游在对方 → 对方末游向我方头游贡
    set_state(page)
    click_head_mate(page, 0, '三游')
    t_gong_cross = page.locator('body').inner_text()
    assert '对方末游向我方头游进贡' in t_gong_cross, f'跨队进贡文案不对：{t_gong_cross[:300]}'

    # 正式模式：头游 + 三游过 A，两队自动回 2，明细标出过 A 方并分隔新局
    set_state(page, levels=[12, 10], current=12, currentTeam=0, mode='official')
    click_head_mate(page, 0, '三游')
    t_official = home(page).inner_text()
    assert '我方级 2' in t_official and '对方级 2' in t_official, '正式模式过 A 后未回 2'
    assert '过 A 获胜' in page.locator('header').inner_text(), 'header 没标出过 A 获胜方'
    click_head_mate(page, 0, '二游')
    page.locator('[data-web-tab="记录"]').first.click()
    detail2 = page.locator('[data-mp-page="pages/history/history"]').first.inner_text()
    assert '过 A 获胜' in detail2, '明细没标出过 A 方'
    assert '过 A 后新局' in detail2, '新局没有分割线'
    page.locator('[data-web-tab="记分"]').first.click()
    assert '过 A 获胜' not in page.locator('header').inner_text(), '新局开打后过 A 横幅应自动收起'
    assert '第 2 局' in page.locator('header').inner_text(), 'header 没显示局数'

    # 双上模式：头游 + 三游不算过 A，继续打 A
    set_state(page, levels=[12, 10], current=12, currentTeam=0, mode='double')
    click_head_mate(page, 0, '三游')
    t_double = home(page).inner_text()
    assert '我方级 A' in t_double, '双上模式不该放头游+三游过关'
    assert 'A 局冲关' in t_double, '双上模式没显示冲 A 次数'

    # 三次回 2：只有失败方回 2，对手级数原封不动，也不是新局
    set_state(page, levels=[12, 11], current=12, currentTeam=0, mode='three')
    for _ in range(3):
        click_head_mate(page, 0, '末游')
    t_three = home(page).inner_text()
    assert '我方级 2' in t_three, '失败方未回 2'
    assert '对方级 K' in t_three, f'对手不该被一起打回 2：{t_three[:260]}'
    assert '冲 A 失败' in t_three and '比赛继续' in t_three, '提示没写清比赛继续'
    page.locator('[data-web-tab="记录"]').first.click()
    d_three = page.locator('[data-mp-page="pages/history/history"]').first.inner_text()
    assert '我方回 2' in d_three and '对方仍在打K' in d_three, f'明细没写清只有我方回 2：{d_three[:300]}'
    assert '两队回 2' not in d_three, '不能再写两队回 2'
    assert '过 A 后新局' not in d_three, '冲 A 失败不是新局，不该出现分割线'
    page.locator('[data-web-tab="记分"]').first.click()

    # 三次过 A：A1 → A2 → A3，第 3 次拿下才过
    set_state(page, levels=[12, 10], current=12, currentTeam=0, mode='threeRound')
    assert page.locator('[data-a-badge]').first.inner_text() == '1', '刚上 A 角标应显示 1'
    click_head_mate(page, 0, '三游')
    assert page.locator('[data-a-badge]').first.inner_text() == '2', '拿下 1 次后角标应显示 2'
    assert '我方级 A' in home(page).inner_text(), '还没满 3 次不该过 A'
    click_head_mate(page, 0, '末游')
    assert page.locator('[data-a-badge]').first.inner_text() == '3', '拿下 2 次后角标应显示 3'
    click_head_mate(page, 0, '二游')
    t_round = home(page).inner_text()
    assert '我方级 2' in t_round and '对方级 2' in t_round, '第 3 次拿下应过 A 回 2'
    owner, style = level(page)
    assert owner == 'we' and style['color'] == 'rgb(176, 47, 32)', f'过 A 后打的是我方的 2，应显示红色：{owner} {style}'

    # A 局冲 A 失败：没有升级，就不能说「上副升 N 级」
    set_state(page, levels=[12, 10], current=12, currentTeam=0, mode='official')
    click_head_mate(page, 0, '末游')
    t_fail = home(page).inner_text()
    assert '我方级 A' in t_fail, '没过 A 应继续打 A'
    assert '上副冲 A 没过' in t_fail, f'A 局失败状态文案不对：{t_fail[:200]}'
    assert '上副升 1 级' not in t_fail, '冲 A 没过不该写成升级'
    page.locator('[data-web-tab="记录"]').first.click()
    detail3 = page.locator('[data-mp-page="pages/history/history"]').first.inner_text()
    assert '/3' not in detail3, '正式模式没有 3 次上限，不该出现 /3'
    assert '打 A 没过去' in detail3, f'A 局明细分项文案不对：{detail3[:300]}'
    page.locator('[data-web-tab="记分"]').first.click()

    # 进贡结论要常驻，不能只闪 3 秒
    set_state(page)
    click_head_mate(page, 0, '末游')
    page.wait_for_timeout(3600)
    t_gong_keep = home(page).inner_text()
    assert '贡给' in t_gong_keep, f'进贡结论没有常驻：{t_gong_keep[:300]}'

    # 局数比分：过一局后头部显示 x : y
    set_state(page, levels=[12, 10], current=12, currentTeam=0, mode='official')
    click_head_mate(page, 0, '三游')
    click_head_mate(page, 0, '二游')
    assert '我方 1 : 0 对方' in page.locator('header').inner_text(), '过 A 后头部没显示比分'

    # 记录页每行都能撤：点第 2 新的一行，连最新的那副一起撤掉
    set_state(page)
    click_head_mate(page, 0, '二游')   # 第 1 副
    click_head_mate(page, 1, '二游')   # 第 2 副
    click_head_mate(page, 0, '三游')   # 第 3 副
    page.locator('[data-web-tab="记录"]').first.click()
    assert page.locator('[data-undo-id]').count() == 3, '三副记录应各有撤销按钮'
    page.locator('[data-undo-id]').nth(1).click()
    page.wait_for_timeout(150)
    assert page.locator('[data-undo-id]').count() == 1, '点第 2 新的一行应撤掉 2 副、只留 1 副'
    page.locator('[data-web-tab="记分"]').first.click()
    assert '共 1 副' not in home(page).inner_text(), '记分页不该显示记录数'
    page.locator('[data-web-tab="记录"]').first.click()
    d_undo = page.locator('[data-mp-page="pages/history/history"]').first.inner_text()
    assert '共 1 副' in d_undo, f'撤销后记录页应只剩 1 副：{d_undo[:200]}'
    page.locator('[data-web-tab="记分"]').first.click()

    # 桌面布局无横向溢出
    overflow = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    assert overflow <= 2, f'桌面版出现横向溢出：{overflow}px'

    print(f'web: 两击记分 ✓  归属色 ✓  本机保存 ✓  每行撤销 ✓  重开 ✓  横向溢出={overflow}px  pageerror={len(errors)}')
    assert not errors, f'网页版有页面错误：{errors}'

    # 多个手机视口检查横向溢出与按钮完整
    for w, h in ((390, 844), (375, 667), (320, 568), (430, 932)):
        mobile = browser.new_page(viewport={'width': w, 'height': h})
        mobile.goto(TARGET.as_uri())
        mobile.wait_for_selector('[data-web-reset]', timeout=15000)
        m_overflow = mobile.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        assert m_overflow <= 2, f'{w}×{h} 出现横向溢出：{m_overflow}px'
        btns = mobile.locator('[data-mp-page="pages/index/index"] button').filter(has_text='末游')
        assert btns.count() == 2, f'{w}×{h} 末游按钮数量不对：{btns.count()}'
        print(f'web-{w}x{h}: 横向溢出={m_overflow}px  末游按钮={btns.count()}')
        mobile.close()
    page.close()
    browser.close()
