import React, { Component } from 'react'
import VideoPlayer from '../../components/VideoPlayer/VideoPlayer'
import { connect } from 'react-redux'
import { Row, Col, Layout, Button, Breadcrumb, Spin } from 'antd'
import { withRouter } from 'react-router-dom'
import { actions as CourseActions } from '../../modules/courses'
import { bindActionCreators } from 'redux'
import './ClassPage.css'


class ClassPage extends Component {
    constructor(props) {
        super(props)
        this.state = {
            PDFVisible: false,
            loadTimedOut: false
        }
    }


    componentWillMount() {
        let lesson = this.props.course.currentLesson
        if (!lesson) {
            // iOS 微信会回收/重载页面，回到 /classpage 时 Redux 已重置为 null。
            // 用点击课程时保存的数据恢复，避免停在无限 loading。
            try { lesson = JSON.parse(localStorage.getItem('class_lesson_bootstrap') || 'null') } catch (e) { /* ignore */ }
            if (lesson && lesson.ID) {
                this.props.actions.updateCurrentLesson(lesson)
            } else {
                lesson = null
            }
        }
        if (lesson) {
            this.props.actions.getVideo({ refID: lesson.ID })
            this.props.actions.getPDF({ refID: lesson.ID })
        }
    }

    componentDidMount() {
        this.loadTimer = setTimeout(() => {
            if (!this.props.course.video || !this.props.course.PDF) {
                this.setState({ loadTimedOut: true })
            }
        }, 12000)
    }

    componentDidUpdate(prevProps) {
        if (
            (!prevProps.course.video && this.props.course.video) ||
            (!prevProps.course.PDF && this.props.course.PDF)
        ) {
            clearTimeout(this.loadTimer)
            if (this.state.loadTimedOut) {
                this.setState({ loadTimedOut: false })
            }
        }
    }

    componentWillUnmount() {
        clearTimeout(this.loadTimer)
    }

    retryLoad = () => {
        const lesson = this.props.course.currentLesson
        if (!lesson) {
            this.onClickBack()
            return
        }
        this.setState({ loadTimedOut: false })
        clearTimeout(this.loadTimer)
        this.loadTimer = setTimeout(() => this.setState({ loadTimedOut: true }), 12000)
        this.props.actions.getVideo({ refID: lesson.ID })
        this.props.actions.getPDF({ refID: lesson.ID })
    }

    renderLoadError = (msg) => (
        <Row className="form-row">
            <Col xs={2} sm={4} md={6} lg={8} xl={8}></Col>
            <Col xs={20} sm={16} md={12} lg={8} xl={8} className="form-container">
                <div style={{ padding: 60, textAlign: 'center', color: '#999' }}>
                    <h3>{msg}</h3>
                    <div style={{ marginTop: 16 }}>
                        <Button type="primary" onClick={this.retryLoad}>重新加载</Button>
                        <Button style={{ marginLeft: 12 }} onClick={this.onClickBack}>返回我的课程</Button>
                    </div>
                </div>
            </Col>
            <Col xs={2} sm={4} md={6} lg={8} xl={8}></Col>
        </Row>
    )

    onClickDoc = async (doc) => {
        await this.props.actions.updateCurrentPDF(doc)
        await this.props.history.push('/classpage/pdfView')
    }


    onClickBack = () => {
        this.props.actions.updateVideo(null)
        this.props.actions.updatePDF(null)
        this.props.history.push('/homepage')
    }

    onOk = () => {
        this.setState({ PDFVisible: false })
    }

    render() {
        if (!this.props.course.currentLesson) {
            return this.renderLoadError('课程信息丢失，请返回课程列表重新进入')
        }
        if (this.state.loadTimedOut) {
            return this.renderLoadError('视频或课件加载超时，请检查网络后重试')
        }
        if (!this.props.course.video || !this.props.course.PDF) {
            return (
                <Row className="form-row">
                    <Col xs={2} sm={4} md={6} lg={8} xl={8}>
                    </Col>
                    <Col xs={20} sm={16} md={12} lg={8} xl={8} className="form-container">
                        <Spin spinning={true} />
                        <div style={{ marginTop: 12, color: '#999' }}>正在加载视频和课件…</div>
                    </Col>
                    <Col xs={2} sm={4} md={6} lg={8} xl={8}>
                    </Col>
                </Row>
            )
        }
        return (
            <div>
                <Spin spinning={!this.props.course.video || !this.props.course.PDF}>
                    <Row gutter={[16, 32]}>
                        <Col span={24} style={{ textAlign: 'left' }}>
                            <Breadcrumb>
                                <Breadcrumb.Item>我的课程</Breadcrumb.Item>
                                <Breadcrumb.Item>{this.props.course.currentLesson.lessonName}</Breadcrumb.Item>
                            </Breadcrumb>
                        </Col>
                    </Row>
                    <Row gutter={[16, 32]}>
                        <Col span={24} style={{ fontSize: '18px' }}>
                            <b>{this.props.course.currentLesson.lessonName}</b>
                        </Col>
                    </Row>
                    <Row gutter={[16, 32]}>
                        <Col span={24}>
                            <VideoPlayer actions={this.props.actions} video={this.props.course.video[0]} onError={this.onClickBack} />
                        </Col>
                    </Row>
                    <Row gutter={[16, 32]}>
                        <Col span={24} style={{ textAlign: 'left' }}>
                            <span>课件:</span><br></br>
                            <ul>
                                {this.props.course.PDF ? this.props.course.PDF.map(doc => (<li key={doc.ID}>
                                    <a onClick={() => this.onClickDoc(doc)}>{doc.coursewareName}</a>
                                </li>)) : "没有课件"}
                            </ul>
                        </Col>
                    </Row>
                    <Row gutter={[16, 32]}>
                        <Col span={24}>
                            <Button type="primary" onClick={this.onClickBack}>返回我的课程</Button>
                        </Col>
                    </Row>
                </Spin>
            </div>
        )
    }
}

const mapStateToProps = state => ({
    course: state.course
})

const mapDispatchToProps = dispatch => ({
    actions: bindActionCreators(CourseActions, dispatch)
})

export default withRouter(connect(mapStateToProps, mapDispatchToProps)(ClassPage))
