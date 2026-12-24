import React, { Component } from 'react'
import { Form, Button, Radio, message, Checkbox, Spin, Alert, Affix, Row, Col, Image, Space, Modal, Pagination, InputNumber } from 'antd'
import moment from 'moment'
import './ExamForm.css'
import { CheckOutlined, CloseOutlined } from '@ant-design/icons'
import { withRouter } from 'react-router-dom'
import axios from 'axios'

const layout = {
    labelCol: { span: 8 },
    wrapperCol: { span: 16 },
};
const font = '1.2em'
const font1 = '1.5em'
const pageSize = 20;

class ExamForm extends Component {
    formRef = React.createRef();
    currQID = 0
    currRe = 0
    loadStart = Date.now()
    // 交卷结果只处理一次，避免重复提示/重复刷新。
    submitHandled = false
    // iOS 微信里 ExamPage 挂载时试卷数据可能还没到，定时器必须等 exam[0] 有效后再启动。
    timersStarted = false

    state = {
        time: 0,
        loading: false,
        buttonDisabled: false,
        submitBtnDisable: true,
        submitConfirmVisible: false,
        showMsg: false,
        currQID: 0,
        answer: false,
        myAnswer: null,
        numPages: null,
        pageNumber: 0,
        currQuestion: null,
        readSec: 3,
        page: 1,
        goPage: 0,
        loadExam: 0,
        showAnswer: false,
        getQuestion: true,
        showQuestion: 0,
        // 旧写法 exam?.[0] 在 exam 为 null 时仍会执行 [0]（且当前 Babel 不支持可选链），
        // iOS 微信里会抛 "null is not an object (evaluating 'exam[0]')" 导致整页白屏。
        answerQty: (this.props.exam && this.props.exam.exam && this.props.exam.exam[0] && this.props.exam.exam[0].answerQty) || 0
    }

    // iOS 微信里接口偶尔一直返回空数据，原页面只剩一个不停转的 Spin。
    // 这里超时后给出明确原因和返回入口。
    renderLoading = (tip) => {
        if (Date.now() - this.loadStart < 12000) {
            return (
                <div style={{ height: '100vh', textAlign: 'center' }}>
                    <Spin spinning />
                    <div style={{ marginTop: 12, color: '#666' }}>{tip || '正在加载试卷…'}</div>
                </div>
            )
        }
        return (
            <div style={{ padding: 60, textAlign: 'center', color: '#666' }}>
                <h3>试卷加载超时</h3>
                <p style={{ color: '#999' }}>{tip || '试卷或题目数据一直没有返回'}</p>
                <div style={{ marginTop: 16 }}>
                    <Button type="primary" onClick={() => window.location.reload()}>重新加载</Button>
                    <Button style={{ marginLeft: 12 }} onClick={() => this.props.history.push('/homepage')}>返回我的课程</Button>
                </div>
            </div>
        )
    }

    onValuesChange = (changedValue, values) => {
        // if (this.props.exam.exam && this.props.exam.exam[0] && this.props.exam.exam[0].status !== 2) {
        //     for (var key in changedValue) {
        //         if (Array.isArray(changedValue[key])) {
        //             var aggre = ''
        //             for (var i = 0; i < changedValue[key].length; i++) {
        //                 aggre += changedValue[key][i]
        //             }
        //             this.props.actions.postSingleQuestion({ ID: key, answer: aggre })
        //         } else {
        //             this.props.actions.postSingleQuestion({ ID: key, answer: changedValue[key] })
        //         }
        //     }
        // }
        
        const exam0 = this.props.exam && this.props.exam.exam && this.props.exam.exam[0];
        if (!exam0) {
            return;
        }
        if (exam0.pkind === 0) {  // 考试
            if (exam0.status !== 2) {
                let myAnswer = ""
                for (let key in changedValue) {
                    if (Array.isArray(changedValue[key])) {
                        let aggre = ''
                        for (let i = 0; i < changedValue[key].length; i++) {
                            aggre += changedValue[key][i]
                        }
                        myAnswer = this.answerSort(aggre)
                        aggre = myAnswer
                        this.props.actions.postSingleQuestion({ ID: key, answer: aggre, pkind: exam0.pkind })
                    } else {
                        this.props.actions.postSingleQuestion({ ID: key, answer: changedValue[key], pkind: exam0.pkind })
                        myAnswer = changedValue[key]
                    }
                }
                this.setState({ answer: true, myAnswer: myAnswer })
            }
        } else {
            // 总题库，错题集，收藏夹
            let myAnswer = ""
            for (let key in changedValue) {
                if (Array.isArray(changedValue[key])) {
                    let aggre = ''
                    for (let i = 0; i < changedValue[key].length; i++) {
                        aggre += changedValue[key][i]
                    }
                    myAnswer = this.answerSort(aggre)
                } else {
                    myAnswer = changedValue[key]
                }
            }
            this.setState({ myAnswer: myAnswer })
        }
    }

    toInitialValues = questions => {
        if (questions) {
            const res = {}
            for (let i = 0; i < questions.length; i++) {
                const question = questions[i]
                if (question.myAnswer && question.myAnswer !== '') {
                    if (question.kindID !== 2) {
                        res[question.ID] = question.myAnswer
                    } else {
                        res[question.ID] = Array.from(question.myAnswer)
                    }
                } else {
                    res[question.ID] = null
                }

            }
            // console.log("res:",questions,res);
            this.setState({ getQuestion: false, showQuestion: 1 })
            return res
        }
    }

    onFinish = values => {
        const exam0 = this.props.exam && this.props.exam.exam && this.props.exam.exam[0];
        if (!exam0) {
            return;
        }
        if (exam0.status === 2) {
            // “重新开始”：后端 addQuestions4StudentExam(mark=1) 会重置 status=0、
            // secondRest 并重新组卷，但这里只请求了题目，redux 里的 exam[0].status
            // 仍是 2，导致新试卷继续按评分模式渲染（对错勾叉、正确答案、得分、解析）。
            // 因此必须同步把本地试卷状态复位为未交卷，并清掉交卷处理标记。
            this.submitHandled = false
            const restartedExam = this.props.exam.exam.map((item, i) => i === 0 ? {
                ...item,
                status: 0,
                score: 0,
                answerQty: 0,
                secondRest: item.minutes ? item.minutes * 60 : item.secondRest,
                startDate: null,
                endDate: null,
                lastDate: null
            } : item)
            this.props.actions.updateExam(restartedExam)
            this.props.actions.updateExamQuestion(null)
            if (this.formRef.current) {
                this.formRef.current.resetFields()
            }
            this.setState({
                getQuestion: true,
                answerQty: 0,
                page: 1,
                showAnswer: false,
                loading: false,
                submitBtnDisable: true,
                readSec: 3
            })
            this.loadStart = Date.now()
            this.props.actions.getExamQuestion({ paperID: exam0.paperID, mark: 1, pkind: 0, examID: exam0.examID, kind: exam0.kind1, page: 1, pageSize, s: 1 })
        } else {
            this.submitHandled = false
            this.props.actions.postExam({ paperID: exam0.paperID })
            this.setState({ loading: true })
        }
        this.setState({ submitConfirmVisible: false, submitBtnDisable: true, readSec: 3 });
    }

    onClickCancel = () => {
        this.setState({ submitConfirmVisible: false, submitBtnDisable: true, readSec: 3 });
    }

    onSubmit = () => {
        this.setState({ submitConfirmVisible: true })
        const t1 = setInterval(() => {
            this.setState({ readSec: this.state.readSec - 1 })
        }, 1000)
        setTimeout(() => {
            this.setState({ submitBtnDisable: false })
            clearInterval(t1)
        }, 3000)
    }

    // 考试计时器：iOS 微信里 ExamPage 挂载时 exam 可能仍是 null，
    // 因此不能只在 componentDidMount 里启动，试卷数据到达后也要调用。
    startExamTimers = () => {
        if (this.timersStarted) {
            return
        }
        const exam0 = this.props.exam && this.props.exam.exam && this.props.exam.exam[0];
        if (!exam0 || exam0.pkind !== 0) {
            return
        }
        this.timersStarted = true
        this.setState({ time: exam0.secondRest })
        this.timer = setInterval(() => {
            if (this.state.time > 0 && this.props.exam.exam && this.props.exam.exam[0].pkind === 0 && this.props.exam.exam[0].status !== 2) {
                const { time } = this.state
                this.props.actions.postTime({ paperID: this.props.exam.exam[0].paperID, secondRest: time })
            }
        }, 10000)    //exam submission Interval

        this.timer2 = setInterval(() => {
            if (this.state.time > 0 && this.props.exam.exam && this.props.exam.exam[0].pkind === 0 && this.props.exam.exam[0].status !== 2) {
                this.setState({ time: this.state.time - 1 })
                if (this.state.time === 1 && this.props.exam.exam[0].kind === 1) {
                    this.onFinish({})
                }
            }
        }, 1000)
    }

    componentDidMount() {
        this.startExamTimers()
    }

    leave = () => {
        this.props.actions.updateLeave(true)
        this.props.history.push('/homepage')
    }

    componentWillUnmount() {
        this.props.actions.updateExam(null)
        this.props.actions.updateExamQuestion(null)
        clearInterval(this.timer)
        clearInterval(this.timer2)
    }

    componentDidUpdate = prevProps => {
        const exam = this.props.exam && this.props.exam.exam;
        if (!exam || !Array.isArray(exam) || exam.length === 0 || !exam[0]) {
            return;
        }
        const exam0 = exam[0]
        // 试卷数据可能在组件挂载之后才到达（iOS 微信里很常见），
        // 此时补启动计时器，保证每 10 秒同步一次考试剩余时间。
        this.startExamTimers()
        if (this.props.exam.postTimeRes) {
            if (this.props.exam.postTimeRes.status === 1) {
                this.onFinish({})
                this.props.actions.updatePostTime(null)
            } else if (this.props.exam.postTimeRes.secondRest !== 0) {
                this.setState({ time: this.props.exam.postTimeRes.secondRest })
                this.props.actions.updatePostTime(null)
            }
        }
        if (!prevProps.exam.exam && exam) {
            this.setState({ time: exam0.secondRest })
        }
        const postRes = this.props.exam.postExamRes
        if (postRes && !this.submitHandled) {
            this.submitHandled = true
            if (Number(postRes.status) === 0) {
                // 立即在本地标记为已交卷：iOS 微信里刷新请求可能拿到空数据，
                // 不能让用户已经交卷成功却看不到任何界面变化。
                const submittedExam = exam.map((item, i) => i === 0 ? { ...item, status: 2 } : item)
                this.props.actions.updateExam(submittedExam)
                message.success(postRes.msg || '交卷成功')
                // 后台继续刷新成绩/每题得分；刷新失败时 saga 会保留现有数据。
                this.props.actions.getExam({ paperID: exam0.paperID, pkind: exam0.pkind, examID: '', username: exam0.username, kind: exam0.kind1 })
                this.props.actions.getExamQuestion({ paperID: exam0.paperID, pkind: exam0.pkind, examID: '', kind: exam0.kind1, page: this.state.page, pageSize, s: 3 })
                this.setState({ getQuestion: true })
            } else {
                message.error(postRes.msg || '交卷失败，请重试')
            }
            this.setState({ loading: false })
            this.props.actions.updatePostExam(null)
            this.props.actions.updateLeave(true)
            if (exam0.kind === 1) {
                this.props.history.push('/homepage')
            }
        }
        // 页面直接在 /exampage 恢复时，试卷刚到但题目还没请求。
        const prevExam0 = prevProps.exam && prevProps.exam.exam && prevProps.exam.exam[0]
        const questions = this.props.exam.examQuestion
        if (!prevExam0 && (!questions || !Array.isArray(questions) || questions.length === 0)) {
            let questionParams = null
            try {
                const saved = JSON.parse(localStorage.getItem('exam_bootstrap_params') || 'null')
                questionParams = saved && saved.questionParams ? saved.questionParams : null
            } catch (e) { /* ignore */ }
            this.props.actions.getExamQuestion(questionParams || {
                paperID: exam0.paperID, pkind: exam0.pkind, examID: exam0.examID,
                kind: exam0.kind1, page: 1, pageSize, onlyWrong: 1, s: 0
            })
            this.setState({ getQuestion: true })
        }
        if (prevProps.exam.exam && prevProps.exam.exam !== exam) {
            this.setState({ time: exam0.secondRest })
        }
        if (this.props.exam.postSingleQuestionRes && exam0.pkind === 0) {
            this.setState({ answerQty: this.props.exam.postSingleQuestionRes.answerQty })
            this.props.actions.updatePostSingleQuestion(null)
        }
        // 原来用 prevProps.exam.examQuestion === null 判断首题到达，重试会让它漏掉；
        // 改为只要 currQuestion 还没设置且题目已到就设置。
        if (exam0.pkind > 0 && !this.state.currQuestion && Array.isArray(questions) && questions.length > 0) {
            let p = (exam0.lastNum >= questions.length ? questions.length - 1 : exam0.lastNum < 0 ? 0 : exam0.lastNum) || 0;
            this.setState({ currQuestion: questions[p], numPages: questions.length, pageNumber: p })
        }
        if (this.state.getQuestion && Array.isArray(questions) && questions !== prevProps.exam.examQuestion) {
            const vs = this.toInitialValues(questions)
            if (vs && this.formRef.current) {
                this.formRef.current.setFieldsValue(vs)
            }
            this.setState({ getQuestion: false })
        }
    }

    showAnswer = () => {
        this.setState({ showAnswer: true });
    }

    onPageChange = (page) => {
        this.props.actions.getExamQuestion({ paperID: this.props.exam.exam[0].paperID, pkind: this.props.exam.exam[0].pkind, examID: '', kind: this.props.exam.exam[0].kind1, page, pageSize, s: 2 });
        this.setState({ getQuestion: true });
        this.setState({ page });
    }

    onChangeGoPage = (value) => {
        // this.setState({ pageNumber: value - 1 });
        const { numPages } = this.state
        let p = (value || 1) - 1
        if (p > numPages - 1) {
            p = numPages - 1;
        }
        this.setState({ pageNumber: p }, () => {
            this.setState({ answer: false, myAnswer: null, currQuestion: this.props.exam.examQuestion[p], showAnswer: false })
        })
        this.props.actions.postTotalExamNum({ num: p, username: this.props.exam.exam[0].username, examID: (this.props.exam.exam[0].kind1 === '4' ? this.props.exam.exam[0].paperID : this.props.exam.exam[0].examID), kind: this.props.exam.exam[0].kind1 })
    };

    previousPage = () => {
        const { pageNumber } = this.state
        let p = 0
        if (pageNumber > 0) {
            this.setState({ pageNumber: pageNumber - 1 }, () => {
                this.setState({ answer: false, myAnswer: null, currQuestion: this.props.exam.examQuestion[pageNumber - 1], showAnswer: false })
            })
            p = pageNumber - 1
        }
        this.props.actions.postTotalExamNum({ num: p, username: this.props.exam.exam[0].username, examID: (this.props.exam.exam[0].kind1 === '4' ? this.props.exam.exam[0].paperID : this.props.exam.exam[0].examID), kind: this.props.exam.exam[0].kind1 })
    }

    nextPage = () => {
        const { pageNumber, numPages } = this.state
        let p = pageNumber
        if (pageNumber < numPages - 1) {
            this.setState({ pageNumber: pageNumber + 1 }, () => {
                this.setState({ answer: false, myAnswer: null, currQuestion: this.props.exam.examQuestion[pageNumber + 1], showAnswer: false })
            })
            p = pageNumber + 1
        }
        if (p > 0) {    //防止意外导致当前页数数据丢失
            this.props.actions.postTotalExamNum({ num: p, username: this.props.exam.exam[0].username, examID: (this.props.exam.exam[0].kind1 === '4' ? this.props.exam.exam[0].paperID : this.props.exam.exam[0].examID), kind: this.props.exam.exam[0].kind1 })
        }
    }

    firstPage = () => {
        const { pageNumber, numPages } = this.state
        let p = 0
        this.setState({ pageNumber: 0 }, () => {
            this.setState({ answer: false, myAnswer: null, currQuestion: this.props.exam.examQuestion[0], showAnswer: false })
        })
        this.props.actions.postTotalExamNum({ num: p, username: this.props.exam.exam[0].username, examID: (this.props.exam.exam[0].kind1 === '4' ? this.props.exam.exam[0].paperID : this.props.exam.exam[0].examID), kind: this.props.exam.exam[0].kind1 })
    }

    answerSort = (str) => {
        const arr = str.split(''); //将字符串转换成数组
        arr.sort(); //对数组进行排序
        return arr.join(''); //将数组转换回字符串
    }

    setFavorite = (enterID, questionID, mark) => {
        const { pageNumber, numPages } = this.state
        this.props.actions.setFavorite({ enterID, questionID, mark });
        message.success(mark === 0 ? '已添加到收藏夹' : '已取消收藏');
        if (mark === 1) {
            //取消收藏后，将该题目从当前列表中删除，向后翻页。
            this.props.exam.examQuestion.splice(pageNumber, 1);
            this.setState({ numPages: numPages - 1, answer: false, myAnswer: null })
            if (pageNumber < numPages - 1) {
                this.setState({ currQuestion: this.props.exam.examQuestion[pageNumber] })
            }
        }
    }

    render() {
        const { exam, examQuestion } = this.props.exam;
        // 空数组是 truthy，原来的 !exam 判断挡不住，随后 exam[0].pkind 访问
        // undefined 会抛异常，导致 React 整页崩溃成白屏。
        const examInvalid = !exam || !Array.isArray(exam) || exam.length === 0 || !exam[0];
        if (examInvalid) {
            if (exam && !Array.isArray(exam)) {
                return (
                    <div style={{ padding: 60, textAlign: 'center', color: '#999' }}>
                        试卷信息加载失败，请返回课程列表后重试。
                        <div style={{ marginTop: 16 }}>
                            <Button type="primary" onClick={() => this.props.history.push('/homepage')}>返回我的课程</Button>
                        </div>
                    </div>
                );
            }
            return this.renderLoading('正在获取试卷信息…')
        }
        if (!examQuestion) {
            return this.renderLoading('正在请求题目…')
        }
        if (!Array.isArray(examQuestion)) {
            return (
                <div style={{ padding: 60, textAlign: 'center', color: '#999' }}>
                    题目加载失败，请返回课程列表后重试。
                    <div style={{ marginTop: 16 }}>
                        <Button type="primary" onClick={() => this.props.history.push('/homepage')}>返回我的课程</Button>
                    </div>
                </div>
            );
        }
        if (examQuestion.length === 0) {
            if (exam[0].pkind === 0) {
                return this.renderLoading('题目列表为空，正在重试…')
            }
            return (
                <div style={{ padding: 60, textAlign: 'center', color: '#999' }}>
                    暂时没有题目，请返回课程列表后重试。
                    <div style={{ marginTop: 16 }}>
                        <Button type="primary" onClick={() => this.props.history.push('/homepage')}>返回我的课程</Button>
                    </div>
                </div>
            );
        }
        return (<Form
            name="exam_form"
            className="login-form"
            // initialValues={this.state.getQuestion && this.props.exam.examQuestion ? this.toInitialValues(this.props.exam.examQuestion) : null}
            onFinish={this.onFinish}
            {...layout}
            layout={"vertical"}
            ref={this.formRef}
            onValuesChange={this.onValuesChange}
        >
            <Affix offsetTop={10}>
                <div className='alert-container'>
                    {this.props.exam.exam[0].pkind === 0 ?
                        <Form.Item>
                            <Row gutter={4} style={{ textAlign: 'center' }}>
                                <Modal title={[<Button type='primary' onClick={this.onClickCancel}>取消</Button>,
                                // <Button onClick={this.onFinish} htmlType="submit">{this.props.exam.exam[0].status !== 2 ? '交卷' : '重新开始'}</Button>
                                <Button onClick={this.onFinish} htmlType="button" disabled={this.state.submitBtnDisable}>{(this.state.readSec === 0 ? '' : this.state.readSec) + (this.props.exam.exam[0].status !== 2 ? '交卷' : '重新开始')}</Button>
                                    , <span style={{ color: 'red', paddingLeft: '10px' }}>{this.props.exam.exam[0].status !== 2 ? '确定要交卷吗？' : '确定要重新开始吗？'}</span>
                                ]} visible={this.state.submitConfirmVisible} footer={[]}>
                                </Modal>
                                <Col span={10}><Alert message={this.props.exam.exam[0].status === 2 ? '得分: ' + this.props.exam.exam[0].score : '' + moment.utc(this.state.time * 1000).format("H:mm:ss")} type='info' /></Col>
                                <Col span={7}><Button style={{ height: '100%' }} type="primary" onClick={this.onSubmit} loading={this.state.loading}>{this.props.exam.exam[0].status !== 2 ? '交卷' : '重新开始'}</Button></Col>
                                {this.props.exam.leave ? <Col span={7}><Button style={{ height: '100%' }} onClick={() => this.leave()}>离开</Button></Col> : null}
                            </Row>
                        </Form.Item>
                        : null}
                </div>
            </Affix>
            <p> </p>
            <div>

                {this.props.exam.exam[0].pkind === 0 ?
                    <div>
                        {this.props.exam.examQuestion.map((question, index) => (
                            <div><Form.Item style={{ textAlign: 'left' }}
                                name={question.ID}
                                key={question.ID}
                                label={
                                    <div>
                                        <span dangerouslySetInnerHTML={{ __html: ((this.state.page - 1) * pageSize + index + 1) + '. ' + '(' + question.kindName + '题 ' + question.scorePer + '分)' + question.questionName }} /><span>{question.image !== '' ? <Image src={axios.defaults.baseURL + question.image} /> : null}</span>
                                        &nbsp;<span>{this.props.exam.exam[0].status === 2 && question.score > 0 ? <CheckOutlined style={question.score > 0 ? { color: 'green' } : { color: 'red' }} /> : null}{this.props.exam.exam[0].status === 2 && question.score === 0 ? <CloseOutlined style={question.score > 1 ? { color: 'green' } : { color: 'red' }} /> : null}</span>
                                        &nbsp;<span style={{ color: 'orange' }}>{this.props.exam.exam[0].status === 2 ? '正确答案: ' + question.answer : null}</span>
                                        &nbsp;&nbsp;<Button type="primary" size="small" shape="round" style={{ height: '80%' }} onClick={() => this.setFavorite(this.props.exam.exam[0].refID, question.questionID, 0)}><span style={{ fontSize: '1em' }}>{(this.props.exam.exam[0].pkind === 3 ? '取消收藏' : '收藏此题')}</span></Button>
                                    </div>
                                }>
                                    {question.kindID !== 2 ?
                                        // <Radio.Group value={question.myAnswer}>
                                        <Radio.Group>
                                            <Row>{question.A !== '' || question.imageA !== '' ? <Radio key={question.ID + 'A'} value='A'>{'A. ' + question.A}</Radio> : null}{question.imageA !== '' ? <Image src={axios.defaults.baseURL + question.imageA} /> : null}</Row>
                                            <Row>{question.B !== '' || question.imageB !== '' ? <Radio key={question.ID + 'B'} value='B'>{'B. ' + question.B}</Radio> : null}{question.imageB !== '' ? <Image src={axios.defaults.baseURL + question.imageB} /> : null}</Row>
                                            <Row>{question.C !== '' || question.imageC !== '' ? <Radio key={question.ID + 'C'} value='C'>{'C. ' + question.C}</Radio> : null}{question.imageC !== '' ? <Image src={axios.defaults.baseURL + question.imageC} /> : null}</Row>
                                            <Row>{question.D !== '' || question.imageD !== '' ? <Radio key={question.ID + 'D'} value='D'>{'D. ' + question.D}</Radio> : null}{question.imageD !== '' ? <Image src={axios.defaults.baseURL + question.imageD} /> : null}</Row>
                                            <Row>{question.E !== '' || question.imageE !== '' ? <Radio key={question.ID + 'E'} value='E'>{'E. ' + question.E}</Radio> : null}{question.imageE !== '' ? <Image src={axios.defaults.baseURL + question.imageE} /> : null}</Row>
                                            <Row>{question.F !== '' || question.imageF !== '' ? <Radio key={question.ID + 'F'} value='F'>{'F. ' + question.F}</Radio> : null}{question.imageF !== '' ? <Image src={axios.defaults.baseURL + question.imageF} /> : null}</Row>
                                        </Radio.Group> :
                                        // <Checkbox.Group value={question.myAnswer?Array.from(question.myAnswer):null}>
                                        <Checkbox.Group>
                                            <Row>{question.A !== '' || question.imageA !== '' ? <Checkbox key={question.ID + 'A'} value='A'>{'A. ' + question.A}</Checkbox> : null}{question.imageA !== '' ? <Image src={axios.defaults.baseURL + question.imageA} /> : null}</Row>
                                            <Row>{question.B !== '' || question.imageB !== '' ? <Checkbox key={question.ID + 'B'} value='B'>{'B. ' + question.B}</Checkbox> : null}{question.imageB !== '' ? <Image src={axios.defaults.baseURL + question.imageB} /> : null}</Row>
                                            <Row>{question.C !== '' || question.imageC !== '' ? <Checkbox key={question.ID + 'C'} value='C'>{'C. ' + question.C}</Checkbox> : null}{question.imageC !== '' ? <Image src={axios.defaults.baseURL + question.imageC} /> : null}</Row>
                                            <Row>{question.D !== '' || question.imageD !== '' ? <Checkbox key={question.ID + 'D'} value='D'>{'D. ' + question.D}</Checkbox> : null}{question.imageD !== '' ? <Image src={axios.defaults.baseURL + question.imageD} /> : null}</Row>
                                            <Row>{question.E !== '' || question.imageE !== '' ? <Checkbox key={question.ID + 'E'} value='E'>{'E. ' + question.E}</Checkbox> : null}{question.imageE !== '' ? <Image src={axios.defaults.baseURL + question.imageE} /> : null}</Row>
                                            <Row>{question.F !== '' || question.imageF !== '' ? <Checkbox key={question.ID + 'F'} value='F'>{'F. ' + question.F}</Checkbox> : null}{question.imageF !== '' ? <Image src={axios.defaults.baseURL + question.imageF} /> : null}</Row>
                                        </Checkbox.Group>

                                    }
                            </Form.Item>
                                {this.props.exam.exam[0].status === 2 && question.memo > '' ? <div style={{ textAlign: 'left' }}><span style={{ color: 'green', fontSize: '1em' }}>解析: </span><span style={{ color: 'red', fontSize: '1em' }}>{question.memo}</span></div> : null}
                            </div>
                        ))}
                        <hr style={{ margin: '3px 0' }} noshadow="true" />
                        <div style={{ fontSize: font, color: 'red' }}> 共{this.props.exam.exam[0].questionQty || 0}已答{this.state.answerQty}题 翻页查看其它题目</div>
                        <Pagination total={this.props.exam.exam[0].questionQty || 0} current={this.state.page} showTotal={''} itemRender={this.itemRender} pageSize={pageSize} showSizeChanger={false} onChange={this.onPageChange} />
                    </div>
                    :
                    this.state.currQuestion ?
                        <div>
                            <Row style={{ textAlign: 'center', margin: '10px' }}>
                                <Space>
                                    {this.state.currQuestion.ID > 0 ?
                                        <div style={{ margin: '10px' }}><span style={{ fontSize: font }}>共{this.state.numPages}题</span>
                                            &nbsp;<InputNumber addonbefore="跳到" style={{ width: '30%', fontSize: font, margin: '3px' }} addonafter="题" size="small" controls={false} min={1} max={this.state.numPages} defaultValue={1} value={this.state.pageNumber + 1} onChange={this.onChangeGoPage} />
                                            &nbsp;<Button danger size="small" onClick={() => this.firstPage()}><span style={{ fontSize: font }}>重做</span></Button>
                                            <br />{this.state.pageNumber>0?<Button type="primary" onClick={() => this.previousPage()}><span style={{ fontSize: font }}>上一题</span></Button>:null}
                                            &nbsp;{this.state.pageNumber<this.state.numPages-1?<Button type="primary" onClick={() => this.nextPage()}><span style={{ fontSize: font }}>下一题</span></Button>:null}
                                            &nbsp;<Button danger size="small" onClick={() => this.leave()}><span style={{ fontSize: font }}>离开</span></Button></div>
                                        :
                                        <div style={{ margin: '10px' }}><Button danger size="small" onClick={() => this.leave()}><span style={{ fontSize: font }}>离开</span></Button></div>
                                    }
                                </Space>
                            </Row>
                            <div><Form.Item style={{ fontSize: '16px', textAlign: 'left' }}
                                name={this.state.currQuestion.ID}
                                key={this.state.currQuestion.ID}
                                label={
                                    <div>
                                        <div style={{ fontSize: font1 }}>
                                            <span>{(this.state.currQuestion.ID > 0 ? (this.state.pageNumber + 1) + '. ' + '(' + this.state.currQuestion.kindName + '题 ' + ')' : '') + this.state.currQuestion.questionName}{this.state.currQuestion.image !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.image} /> : null}</span>
                                            {/* &nbsp;<span>{this.state.myAnswer ? (this.state.myAnswer === this.state.currQuestion.answer ? <CheckOutlined style={{ color: 'green' }} /> : <CloseOutlined style={{ color: 'red' }} />) : null}</span> */}
                                            &nbsp;<span style={{ color: 'orange' }}>{this.state.showAnswer ? '正确答案: ' + this.state.currQuestion.answer : null}</span>
                                            <div>
                                            {this.state.currQuestion.ID > 0 ? <Button type="primary" size="small" shape="round" style={{ height: '80%', marginLeft: '5px' }} onClick={() => this.setFavorite(this.props.exam.exam[0].paperID, this.state.currQuestion.questionID, (this.props.exam.exam[0].pkind === 3 ? 1 : 0))}><span style={{ fontSize: font }}>{(this.props.exam.exam[0].pkind === 3 ? '取消收藏' : '收藏此题')}</span></Button> : null}
                                            {this.state.showAnswer ? null : <Button type="primary" size="small" shape="round" style={{ height: '80%', marginLeft: '5px' }} onClick={() => this.showAnswer()}><span style={{ fontSize: font }}>答案</span></Button>}
                                            </div>
                                        </div>
                                    </div>
                                }>
                                    {this.state.currQuestion.kindID !== 2 ?
                                        <Radio.Group value=''>
                                            <Row>{this.state.currQuestion.A !== '' || this.state.currQuestion.imageA !== '' ? <Radio key={this.state.currQuestion.ID + 'A'} value='A'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'A. ' + this.state.currQuestion.A }} /></Radio> : null}{this.state.currQuestion.imageA !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageA} /> : null}</Row>
                                            <Row>{this.state.currQuestion.B !== '' || this.state.currQuestion.imageB !== '' ? <Radio key={this.state.currQuestion.ID + 'B'} value='B'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'B. ' + this.state.currQuestion.B }} /></Radio> : null}{this.state.currQuestion.imageB !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageB} /> : null}</Row>
                                            <Row>{this.state.currQuestion.C !== '' || this.state.currQuestion.imageC !== '' ? <Radio key={this.state.currQuestion.ID + 'C'} value='C'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'C. ' + this.state.currQuestion.C }} /></Radio> : null}{this.state.currQuestion.imageC !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageC} /> : null}</Row>
                                            <Row>{this.state.currQuestion.D !== '' || this.state.currQuestion.imageD !== '' ? <Radio key={this.state.currQuestion.ID + 'D'} value='D'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'D. ' + this.state.currQuestion.D }} /></Radio> : null}{this.state.currQuestion.imageD !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageD} /> : null}</Row>
                                            <Row>{this.state.currQuestion.E !== '' || this.state.currQuestion.imageE !== '' ? <Radio key={this.state.currQuestion.ID + 'E'} value='E'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'E. ' + this.state.currQuestion.E }} /></Radio> : null}{this.state.currQuestion.imageE !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageE} /> : null}</Row>
                                            <Row>{this.state.currQuestion.F !== '' || this.state.currQuestion.imageF !== '' ? <Radio key={this.state.currQuestion.ID + 'F'} value='F'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'F. ' + this.state.currQuestion.F }} /></Radio> : null}{this.state.currQuestion.imageF !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageF} /> : null}</Row>
                                        </Radio.Group> :
                                        <Checkbox.Group value=''>
                                            <Row>{this.state.currQuestion.A !== '' || this.state.currQuestion.imageA !== '' ? <Checkbox key={this.state.currQuestion.ID + 'A'} value='A'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'A. ' + this.state.currQuestion.A }} /></Checkbox> : null}{this.state.currQuestion.imageA !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageA} /> : null}</Row>
                                            <Row>{this.state.currQuestion.B !== '' || this.state.currQuestion.imageB !== '' ? <Checkbox key={this.state.currQuestion.ID + 'B'} value='B'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'B. ' + this.state.currQuestion.B }} /></Checkbox> : null}{this.state.currQuestion.imageB !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageB} /> : null}</Row>
                                            <Row>{this.state.currQuestion.C !== '' || this.state.currQuestion.imageC !== '' ? <Checkbox key={this.state.currQuestion.ID + 'C'} value='C'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'C. ' + this.state.currQuestion.C }} /></Checkbox> : null}{this.state.currQuestion.imageC !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageC} /> : null}</Row>
                                            <Row>{this.state.currQuestion.D !== '' || this.state.currQuestion.imageD !== '' ? <Checkbox key={this.state.currQuestion.ID + 'D'} value='D'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'D. ' + this.state.currQuestion.D }} /></Checkbox> : null}{this.state.currQuestion.imageD !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageD} /> : null}</Row>
                                            <Row>{this.state.currQuestion.E !== '' || this.state.currQuestion.imageE !== '' ? <Checkbox key={this.state.currQuestion.ID + 'E'} value='E'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'E. ' + this.state.currQuestion.E }} /></Checkbox> : null}{this.state.currQuestion.imageE !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageE} /> : null}</Row>
                                            <Row>{this.state.currQuestion.F !== '' || this.state.currQuestion.imageF !== '' ? <Checkbox key={this.state.currQuestion.ID + 'F'} value='F'><span style={{ fontSize: font1 }} dangerouslySetInnerHTML={{ __html: 'F. ' + this.state.currQuestion.F }} /></Checkbox> : null}{this.state.currQuestion.imageF !== '' ? <Image src={axios.defaults.baseURL + this.state.currQuestion.imageF} /> : null}</Row>
                                        </Checkbox.Group>
                                    }
                            </Form.Item>
                                {this.state.showAnswer && this.state.currQuestion.memo > '' ? <div style={{ textAlign: 'left' }}><span style={{ color: 'green', fontSize: font1 }}>解析: </span><span style={{ color: 'red', fontSize: font1 }}>{this.state.currQuestion.memo}</span></div> : null}
                            </div>
                        </div>
                    : null
                }
            </div>
        </Form>
        )
    }
}
export default withRouter(ExamForm)