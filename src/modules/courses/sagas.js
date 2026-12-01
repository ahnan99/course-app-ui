import { takeLatest, all, call, put } from 'redux-saga/effects'
import { actions, types } from '../courses'
import { handleAuthenticationErrors } from '../util/errorHandling'
import axios from 'axios'

//watchers
function* courseWatch() {
    yield takeLatest(types.GET_COURSELIST, loadCourseWorker)
}

function* lessonWatch() {
    yield takeLatest(types.GET_LESSONLIST, loadLessonWorker)
}

function* videoWatch() {
    yield takeLatest(types.GET_VIDEO, loadVideoWorker)
}

function* pdfWatch() {
    yield takeLatest(types.GET_PDF, loadPDFWorker)
}

function* maxTimeWatch() {
    yield takeLatest(types.POST_MAX_TIME, updateMaxTimeWorker)
}

function* maxPageWatch() {
    yield takeLatest(types.POST_MAX_PAGE, updateMaxPageWorker)
}

function* signatureWatch() {
    yield takeLatest(types.POST_SIGNATURE, updateSignatureWorker)
}

function* paymentWatch() {
    yield takeLatest(types.POST_PAYMENT, updatePaymentWorker)
}

export function getCourseList(data) {
    return axios.get('/students/getStudentCourseList', {
        params: data
    })
}

export function getLessonList(data) {
    return axios.get('/students/getStudentLessonListByUser', {
        params: data
    })
}

export function getVideo(data) {
    return axios.get('/students/getStudentVideo', {
        params: data
    })
}

export function getPDF(data) {
    return axios.get('/students/getStudentCourseware', {
        params: data
    })
}

export function postMaxTime(data, config) {
    return axios.post('/students/update_video_currentTime', data, config)
}

export function postMaxPage(data) {
    return axios.post('/students/update_courseware_currentPage', data)
}

export function postSignature(data) {
    return axios.post('/files/uploadBase64img', data)
}

export function postPayment(data) {
    return axios.post('/public/enterPay', data)
}

//workers
function* loadCourseWorker(action) {
    yield put(actions.courseListLoading(true))
    try {
        const response = yield call(getCourseList, action.payload)
        yield put(actions.updateCourseList(response.data))
        yield put(actions.courseListLoading(false))
    } catch (error) {
        // 401/501 已在 axios 层做一次延迟重试；只有重试仍失败才会走到这里。
        yield put(actions.courseListLoading(false))
        yield handleAuthenticationErrors(error);
    }
}

function* loadLessonWorker(action) {
    try {
        const response = yield call(getLessonList, action.payload)
        yield put(actions.updateLessonList(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* loadVideoWorker(action) {
    try {
        const response = yield call(getVideo, action.payload)
        yield put(actions.updateVideo(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* loadPDFWorker(action) {
    try {
        const response = yield call(getPDF, action.payload)
        yield put(actions.updatePDF(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* updateMaxTimeWorker(action) {
    try {
        const response = yield call(postMaxTime, action.payload)
        yield put(actions.updateMaxTime(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
        // 通讯失败：通过 maxTimeRes 通知 VideoPlayer 关闭视频页
        yield put(actions.updateMaxTime({ error: true, message: '视频进度上报失败，请检查网络后重试' }))
    }
}

function* updateMaxPageWorker(action) {
    try {
        const response = yield call(postMaxPage, action.payload)
        yield put(actions.updateMaxPage(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* updateSignatureWorker(action) {
    try {
        const response = yield call(postSignature, action.payload)
        yield put(actions.updateSignature(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

function* updatePaymentWorker(action) {
    try {
        const response = yield call(postPayment, action.payload)
        yield put(actions.updatePayment(response.data))
    } catch (error) {
        yield handleAuthenticationErrors(error);
    }
}

export const workers = {
    loadCourseWorker,
    loadLessonWorker,
    loadVideoWorker,
    loadPDFWorker,
    updateMaxTimeWorker,
    updateMaxPageWorker,
    updateSignatureWorker,
    updatePaymentWorker
}

export default function* saga() {
    yield all([courseWatch(),lessonWatch(),pdfWatch(),videoWatch(),maxTimeWatch(),maxPageWatch(),signatureWatch(),paymentWatch()])
}