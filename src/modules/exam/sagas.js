import { takeLatest, all, call, put, select } from 'redux-saga/effects'
import { actions, types } from '../exam'
import { handleAuthenticationErrors } from '../util/errorHandling'
import axios from 'axios'

// iOS 微信 WKWebView 里 GET 请求偶发拿到空数组 [] 或 {status:9} 错误对象，
// 前端拿到后 exam[0] 访问会崩溃或把已交卷状态覆盖掉。这里重试几次，
// 仍无效时返回 null，由 worker 决定是否保留已有数据。
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

function* callWithEmptyRetry(endpoint, payload, isValid) {
    let data
    for (let i = 0; i < 4; i++) {
        const response = yield call(endpoint, payload)
        data = response.data
        if (isValid(data)) {
            return data
        }
        if (i < 3) {
            yield call(delay, 400 * (i + 1))
        }
    }
    return null
}

//watchers
function* examWatch() {
    yield takeLatest(types.GET_EXAM, getExamWorker)
}

function* realExamListWatch() {
    yield takeLatest(types.GET_REAL_EXAM_LIST, getRealExamListWorker)
}

function* examQuestionWatch() {
    yield takeLatest(types.GET_EXAM_QUESTION, getExamQuestionWorker)
}

function* postExamWatch() {
    yield takeLatest(types.POST_EXAM, postExamWorker)
}

function* postTimeWatch() {
    yield takeLatest(types.POST_TIME, postTimeWorker)
}

function* postSingleQuestionWatch() {
    yield takeLatest(types.POST_SINGLE_QUESION, postSingleQuestionWorker)
}

function* postTotalExamNumWatch() {
    yield takeLatest(types.POST_TOTALEXAM_NUM, postTotalExamNumWorker)
}

function* setFavoriteWatch() {
    yield takeLatest(types.SET_FAVORITE, setFavoriteWorker)
}

//endPoints
export function getExamEndpoint(data) {
    return axios.get('/students/getStudentExamInfo', {
        params: data
    })
}

export function getRealExamListEndpoint(data) {
    return axios.get('/students/getExamListByUsername', {
        params: data
    })
}

export function postExamEndpoint(data) {
    return axios.post('/students/submit_student_exam', data)
}

export function getExamQuestionEndpoint(data) {
    return axios.get('/students/getStudentQuestionList', {
        params: data
    })
}

export function postTimeEndpoint(data) {
    return axios.post('/students/update_student_exam_secondRest', data)
}

export function postSingleQuestionEndpoint(data) {
    return axios.post('/students/update_student_question_answer', data)
}

export function postTotalExamEndpoint(data) {
    return axios.post('/students/update_student_total_num', data)
}

export function setFavoriteEndpoint(data) {
    return axios.post('/students/setFavoriteQuestion', data)
}

//workers
function* getExamWorker(action) {
    try {
        const data = yield call(callWithEmptyRetry, getExamEndpoint, action.payload,
            data => Array.isArray(data) && data.length > 0 && !!data[0])
        // 空数据时保留已有试卷，避免交卷后的本地已提交状态被覆盖掉。
        if (data) {
            yield put(actions.updateExam(data))
        }
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* getRealExamListWorker(action) {
    try {
        const response = yield call(getRealExamListEndpoint, action.payload)
        yield put(actions.updateRealExamList(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* getExamQuestionWorker(action) {
    try {
        const data = yield call(callWithEmptyRetry, getExamQuestionEndpoint, action.payload,
            data => Array.isArray(data) && data.length > 0 && !!data[0])
        if (data) {
            yield put(actions.updateExamQuestion(data))
        } else {
            // 首次加载确实没有题目时写入空数组，页面给出“暂时没有题目”提示；
            // 已有题目时跳过，避免交卷后被空结果覆盖成加载页。
            const current = yield select(state => state.exam && state.exam.examQuestion)
            if (!current) {
                yield put(actions.updateExamQuestion([]))
            }
        }
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* postExamWorker(action) {
    try {
        const response = yield call(postExamEndpoint, action.payload)
        yield put(actions.updatePostExam(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* postTimeWorker(action) {
    try {
        const response = yield call(postTimeEndpoint, action.payload)
        yield put(actions.updatePostTime(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* postSingleQuestionWorker(action) {
    try {
        const response = yield call(postSingleQuestionEndpoint, action.payload)
        yield put(actions.updatePostSingleQuestion(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* postTotalExamNumWorker(action) {
    try {
        const response = yield call(postTotalExamEndpoint, action.payload)
        yield put(actions.updatePostTotalExamNum(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* setFavoriteWorker(action) {
    try {
        const response = yield call(setFavoriteEndpoint, action.payload)
        yield put(actions.updateSetFavorite(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

export const workers = {
    getExamQuestionWorker,
    getExamWorker,
    postExamWorker,
    postTimeWorker,
    postSingleQuestionWorker,
    getRealExamListWorker,
    postTotalExamNumWorker,
    setFavoriteWorker
}

export default function* saga() {
    yield all([
        examWatch(),
        postExamWatch(),
        postTimeWatch(),
        examQuestionWatch(),
        postSingleQuestionWatch(),
        realExamListWatch(),
        postTotalExamNumWatch(),
        setFavoriteWatch(),
    ])
}