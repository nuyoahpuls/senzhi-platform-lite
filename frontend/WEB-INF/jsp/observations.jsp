<%@ page contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<!doctype html>
<html lang="zh-CN">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>个人观察手记 · 森知</title>
        <link rel="stylesheet" href="/css/main.css">
    </head>
    <body>
        <main class="paper">
            <a href="/#workspace">返回工作台</a>
            <h1>个人观察手记</h1>
            <p><c:out value="${applicationScope.platformName}"/> · <c:out value="${requestScope.name}"/></p>

            <c:if test="${not empty sessionScope.savedDraft}">
                <p role="status">已保存草稿“<c:out value="${sessionScope.savedDraft}"/>”</p>
                <c:remove var="savedDraft" scope="session"/>
            </c:if>
            <c:if test="${not empty sessionScope.deletedNotice}">
                <p role="status"><c:out value="${sessionScope.deletedNotice}"/></p>
                <c:remove var="deletedNotice" scope="session"/>
            </c:if>

            <a class="btn primary" href="/practice/observations?edit=new">新增观察草稿</a>

            <form class="filters" method="get" action="/practice/observations">
                <label>
                    标题关键词
                    <input name="q" maxlength="160" value="<c:out value='${query}'/>">
                </label>
                <label>
                    排序
                    <select name="sort">
                        <option value="recent">最近更新</option>
                        <option value="name" ${sortOrder=='name'?'selected':''}>标题</option>
                    </select>
                </label>
                <input type="hidden" name="size" value="${pageSize}">
                <button>查询</button>
            </form>

            <section id="practice-list">
                <form method="post" action="/practice/observations" onsubmit="return confirm('确认删除所选观察草稿？');">
                    <input type="hidden" name="action" value="delete">
                    <div class="toolbar selection-tools">
                        <label><input type="checkbox" id="select-all"> 全选本页草稿</label>
                        <span id="selected-count">已选 0 条</span>
                        <button type="submit" class="danger" id="batch-delete" disabled>批量删除观察</button>
                    </div>

                    <c:choose>
                        <c:when test="${empty records}">
                            <div class="empty">没有符合条件的记录</div>
                        </c:when>
                        <c:otherwise>
                            <div class="tablewrap">
                                <table>
                                    <thead>
                                        <tr>
                                            <th class="selectcol"></th>
                                            <th scope="col">观察</th>
                                            <th scope="col">状态</th>
                                            <th scope="col">草稿</th>
                                            <th scope="col">操作</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <c:forEach items="${records}" var="r">
                                            <tr class="selectable-row">
                                                <td class="selectcol">
                                                    <input type="checkbox" name="ids" value="${r.id}" ${r.state == '草稿' ? 'data-draft="1"' : 'disabled title="仅草稿状态可删除"'}>
                                                </td>
                                                <td><a href="/#item/${r.id}"><c:out value="${r.title}"/></a></td>
                                                <td><c:out value="${r.state}"/></td>
                                                <td>
                                                    <c:choose>
                                                        <c:when test="${r.state == '草稿'}">
                                                            <a href="/practice/observations?edit=${r.id}">编辑</a>
                                                        </c:when>
                                                        <c:otherwise>—</c:otherwise>
                                                    </c:choose>
                                                </td>
                                                <td class="actioncell">
                                                    <button type="submit" name="ids" value="${r.id}" ${r.state == '草稿' ? '' : 'disabled title="仅草稿状态可删除"'}>删除观察</button>
                                                </td>
                                            </tr>
                                        </c:forEach>
                                    </tbody>
                                </table>
                            </div>
                        </c:otherwise>
                    </c:choose>
                </form>

                <form class="pager" method="get" action="/practice/observations">
                    <span>共 ${total} 条 · 第 ${pageNumber} / ${lastPage} 页</span>
                    <input type="hidden" name="q" value="<c:out value='${query}'/>">
                    <input type="hidden" name="sort" value="<c:out value='${sortOrder}'/>">
                    <div class="toolbar">
                        <button name="page" value="${pageNumber - 1}" ${pageNumber <= 1 ? 'disabled' : ''}>上一页</button>
                        <button name="page" value="${pageNumber + 1}" ${pageNumber >= lastPage ? 'disabled' : ''}>下一页</button>
                        <label>
                            每页
                            <select name="size" onchange="this.form.submit()">
                                <c:forTokens items="8,10,20,50,100" delims="," var="s">
                                    <option value="${s}" ${pageSize == s ? 'selected' : ''}>${s}</option>
                                </c:forTokens>
                            </select>
                            条
                        </label>
                    </div>
                </form>
            </section>
        </main>
        <script>
            const selectAll = document.getElementById("select-all");
            const boxes = [...document.querySelectorAll('input[data-draft="1"]')];
            const countEl = document.getElementById("selected-count");
            const batchBtn = document.getElementById("batch-delete");
            function syncSelection() {
                const n = boxes.filter(b => b.checked).length;
                countEl.textContent = "已选 " + n + " 条";
                batchBtn.disabled = n === 0;
                if (selectAll) {
                    selectAll.disabled = boxes.length === 0;
                    selectAll.checked = boxes.length > 0 && n === boxes.length;
                }
            }
            if (selectAll) selectAll.onchange = () => { boxes.forEach(b => b.checked = selectAll.checked); syncSelection(); };
            boxes.forEach(b => b.onchange = syncSelection);
            syncSelection();
        </script>
    </body>
</html>
